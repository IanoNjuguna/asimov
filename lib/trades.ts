// The writer for public.trades, and the guard that keeps a page render from turning into a poller.
//
// Two stages, because the tape and the chain know different things. The tape says who traded what
// and when, and names its own order id; it does not carry a transaction signature or a slot. So a
// fill is written straight away from the tape, and the chain completes the row afterwards, one
// wallet at a time, so the board can point at the transaction that moved the money.
//
// Server only: both calls carry the service key, and the browser never talks to Supabase here.
//
// The venue is keyless at 0.5 req/s, so the refresh is lazy and windowed: a reader arriving at a
// board older than ten seconds triggers one poll, and twenty readers inside that window share it.
import { getTape } from "@/lib/jup";
import { rpcCall, RpcError } from "@/lib/rpc";
import { usdcMoved, type FullTransaction } from "@/lib/receipts";
import { parseFills, uniqueFills, type TradeRow } from "@/lib/tape";

/** How stale the board may be before a read of it triggers a poll. */
export const STALE_MS = 10_000;

/** Wallets enriched per refresh. Each one costs a chain call, and the board must not wait on many. */
const MAX_WALLETS = 3;

/** Rows completed per refresh, for the same reason. */
const MAX_PATCHES = 6;

/** A fill and the transaction that moved it cannot be far apart in time. */
const MATCH_WINDOW_SECONDS = 300;

type Env = { url: string; key: string };

function env(): Env | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

/**
 * Ten seconds have passed since the last attempt.
 *
 * The attempt is stamped BEFORE the work, not after, so a failing poll waits its turn like a good
 * one: a venue that is rate limiting or down must not be retried on every request.
 */
export function isStale(lastAttempt: number, now: number): boolean {
  return now - lastAttempt >= STALE_MS;
}

/** One fill's row as the venue reports it, written with the venue's own id as the key. */
export async function upsertFills(rows: TradeRow[]): Promise<void> {
  const config = env();
  if (!config || rows.length === 0) return;

  const res = await fetch(`${config.url}/rest/v1/trades?on_conflict=trade_id,block_time`, {
    method: "POST",
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      // A re-read of the same window is a no-op rather than a rewrite, so a completed row keeps
      // the signature enrichment gave it.
      Prefer: "resolution=ignore-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`The tape write answered ${res.status}.`);
}

type Pending = { trade_id: string; wallet: string; usdc_delta: string; block_time: string };

/** Rows the tape wrote that the chain has not named yet, newest first. */
async function pendingRows(): Promise<Pending[]> {
  const config = env();
  if (!config) return [];

  const query =
    "/rest/v1/trades?select=trade_id,wallet,usdc_delta,block_time&signature=is.null&order=block_time.desc&limit=25";
  const res = await fetch(`${config.url}${query}`, {
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`The pending read answered ${res.status}.`);

  const body: unknown = await res.json();
  if (!Array.isArray(body)) return [];

  const rows: Pending[] = [];
  for (const raw of body) {
    if (typeof raw !== "object" || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const tradeId = record.trade_id;
    const wallet = record.wallet;
    const delta = record.usdc_delta;
    const at = record.block_time;
    if (typeof tradeId !== "string" || !tradeId) continue;
    if (typeof wallet !== "string" || !wallet) continue;
    if (typeof delta !== "string" && typeof delta !== "number") continue;
    if (typeof at !== "string" || !at) continue;
    rows.push({ trade_id: tradeId, wallet, usdc_delta: String(delta), block_time: at });
  }
  return rows;
}

/**
 * A wallet's newest transactions, full enough to read its USDC movement.
 *
 * `lib/receipts.ts` owns the wallet's own history view; this read exists for one fill's identity,
 * and it asks for ten transactions instead of a page because a fill is always recent.
 */
async function newestTransactions(owner: string): Promise<FullTransaction[]> {
  try {
    const page = await rpcCall<{ data?: FullTransaction[] }>("getTransactionsForAddress", [
      owner,
      {
        transactionDetails: "full",
        sortOrder: "desc",
        limit: 10,
        commitment: "confirmed",
        encoding: "jsonParsed",
        // 1 accepts legacy, 0 and 1; at 0 a single version 1 transaction fails the whole page.
        maxSupportedTransactionVersion: 1,
      },
    ]);
    return page.data ?? [];
  } catch (e) {
    // A node without the method is not a failure of the board: it leaves the row unenriched.
    if (e instanceof RpcError && (e.code === -32601 || e.code === -32602)) return [];
    throw e;
  }
}

/**
 * The transaction behind one fill, or null when no candidate is close enough to claim.
 *
 * The tape gives a size and a second; the chain gives a signed movement and a slot. A candidate
 * has to agree on direction, be inside the time window, and be a transaction that did not fail.
 * The nearest in time wins, and the larger movement breaks a tie, because two fills of one order
 * can land in one second.
 */
export function matchFill(
  fill: { usdcMicro: string; at: number },
  transactions: FullTransaction[],
  wallet: string,
): { signature: string; slot: number | null } | null {
  const wantNegative = fill.usdcMicro.trim().startsWith("-");

  let best: { signature: string; slot: number | null; gap: number; size: bigint } | null = null;

  for (const tx of transactions) {
    if (tx.meta?.err) continue;
    const signature = tx.transaction?.signatures?.[0];
    if (!signature) continue;
    const at = typeof tx.blockTime === "number" ? tx.blockTime : null;
    if (at === null) continue;

    const moved = usdcMoved(tx, wallet);
    if (moved === null || moved === BigInt(0)) continue;
    // A buy takes USDC out, so the chain and the tape must agree about the direction.
    if (wantNegative !== moved < BigInt(0)) continue;

    const gap = Math.abs(at - fill.at);
    if (gap > MATCH_WINDOW_SECONDS) continue;

    const size = moved < BigInt(0) ? -moved : moved;
    if (best === null || gap < best.gap || (gap === best.gap && size > best.size)) {
      best = { signature, slot: typeof tx.slot === "number" ? tx.slot : null, gap, size };
    }
  }

  return best === null ? null : { signature: best.signature, slot: best.slot };
}

/** Second stage: name the transaction on rows the tape already wrote. */
async function enrichPending(): Promise<void> {
  const config = env();
  if (!config) return;

  const pending = await pendingRows();
  if (pending.length === 0) return;

  const byWallet = new Map<string, Pending[]>();
  for (const row of pending) {
    const list = byWallet.get(row.wallet) ?? [];
    list.push(row);
    byWallet.set(row.wallet, list);
  }

  let patched = 0;
  for (const [wallet, rows] of [...byWallet].slice(0, MAX_WALLETS)) {
    const transactions = await newestTransactions(wallet);
    if (transactions.length === 0) continue;

    for (const row of rows) {
      if (patched >= MAX_PATCHES) return;

      const at = Date.parse(row.block_time) / 1000;
      if (!Number.isFinite(at)) continue;

      const match = matchFill({ usdcMicro: row.usdc_delta, at }, transactions, wallet);
      if (!match) continue;

      const query = `/rest/v1/trades?trade_id=eq.${encodeURIComponent(row.trade_id)}&wallet=eq.${encodeURIComponent(wallet)}`;
      const res = await fetch(`${config.url}${query}`, {
        method: "PATCH",
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ signature: match.signature, slot: match.slot }),
        cache: "no-store",
      });
      if (res.ok) patched += 1;
    }
  }
}

/** One pass: the venue's window, then the chain's names for the rows it left anonymous. */
export async function refreshTrades(): Promise<void> {
  const fills = uniqueFills(parseFills(await getTape()));
  if (fills.length > 0) await upsertFills(fills);
  await enrichPending();
}

let lastAttempt = 0;
let running: Promise<void> | null = null;

/**
 * Make the board as fresh as the venue allows, or do nothing.
 *
 * Never throws: a board that cannot be refreshed still renders what the database already holds, and
 * the number of rows is the board's own truth. A refresh in flight is shared rather than repeated,
 * which is what keeps a burst of readers down to one request each for the venue and the chain.
 */
export async function ensureTradesFresh(now: number = Date.now()): Promise<void> {
  if (running) return running;
  if (!isStale(lastAttempt, now)) return;

  lastAttempt = now;
  running = refreshTrades()
    .catch(() => {
      // Nothing to say on the page: the read after this one still renders the stored board.
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Test seam: forget the window so a suite can drive two refreshes in a row. */
export function resetTradesGuard(): void {
  lastAttempt = 0;
  running = null;
}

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
// The window itself lives in `public.refresh_window`, because a Workers deploy is many isolates and
// an in-memory one would reset with each of them.
import { getTape, JUPUSD_MINT } from "@/lib/jup";
import { rpcCall, RpcError } from "@/lib/rpc";
import { tokenMoved, type FullTransaction } from "@/lib/receipts";
import { parseFills, uniqueFills, type TradeRow } from "@/lib/tape";

/** How stale the board may be before a read of it triggers a poll. */
export const STALE_MS = 10_000;

/** Wallets enriched per refresh. Each one costs a chain call, and the board must not wait on many. */
const MAX_WALLETS = 3;

/** Rows completed per refresh, for the same reason. */
const MAX_PATCHES = 6;

/** A fill and the transaction that moved it cannot be far apart in time. */
const MATCH_WINDOW_SECONDS = 300;

/**
 * How far the wallet's actual movement may sit from the venue's notional.
 *
 * They are not the same number: the tape quotes the trade's size, and the wallet pays that size plus
 * whatever the fill cost it. Measured on one active wallet, three fills came back 0%, +5.2% and
 * +3.6% of the notional. Ten percent admits the drift and still rejects a different fill's amount.
 */
const MATCH_TOLERANCE = BigInt(10);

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

type Pending = { trade_id: string; wallet: string; usd_delta: string; block_time: string };

/** Rows the tape wrote that the chain has not named yet, newest first. */
async function pendingRows(): Promise<Pending[]> {
  const config = env();
  if (!config) return [];

  const query =
    "/rest/v1/trades?select=trade_id,wallet,usd_delta,block_time&signature=is.null&order=block_time.desc&limit=25";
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
    const delta = record.usd_delta;
    const at = record.block_time;
    if (typeof tradeId !== "string" || !tradeId) continue;
    if (typeof wallet !== "string" || !wallet) continue;
    if (typeof delta !== "string" && typeof delta !== "number") continue;
    if (typeof at !== "string" || !at) continue;
    rows.push({ trade_id: tradeId, wallet, usd_delta: String(delta), block_time: at });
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
 * The tape gives a size and a second; the chain gives a signed movement and a slot. A candidate has
 * to agree on direction, be inside the time window, be a transaction that did not fail, and move
 * within the tolerance of this fill's notional.
 *
 * Among those, the amount decides and the clock breaks a tie. The amount is what identifies a fill:
 * a wallet trading twice in one minute has two transactions seconds apart, and picking the nearer
 * one names the wrong transaction whenever the sizes differ.
 */
export function matchFill(
  fill: { usdMicro: string; at: number },
  transactions: FullTransaction[],
  wallet: string,
): { signature: string; slot: number | null } | null {
  const wantNegative = fill.usdMicro.trim().startsWith("-");
  const notional = BigInt(fill.usdMicro.replace(/^[-+]/, ""));

  let best: { signature: string; slot: number | null; error: bigint; gap: number } | null = null;

  for (const tx of transactions) {
    if (tx.meta?.err) continue;
    const signature = tx.transaction?.signatures?.[0];
    if (!signature) continue;
    const at = typeof tx.blockTime === "number" ? tx.blockTime : null;
    if (at === null) continue;

    const moved = tokenMoved(tx, wallet, JUPUSD_MINT);
    if (moved === null || moved === BigInt(0)) continue;
    // A buy takes the money out, so the chain and the tape must agree about the direction.
    if (wantNegative !== moved < BigInt(0)) continue;

    const gap = Math.abs(at - fill.at);
    if (gap > MATCH_WINDOW_SECONDS) continue;

    const size = moved < BigInt(0) ? -moved : moved;

    if (notional > BigInt(0)) {
      const error = size > notional ? size - notional : notional - size;
      const allowance = (notional * MATCH_TOLERANCE) / BigInt(100);
      if (error > allowance) continue;

      if (best === null || error < best.error || (error === best.error && gap < best.gap)) {
        best = { signature, slot: typeof tx.slot === "number" ? tx.slot : null, error, gap };
      }
      continue;
    }

    if (best === null || gap < best.gap) {
      best = { signature, slot: typeof tx.slot === "number" ? tx.slot : null, error: BigInt(0), gap };
    }
  }

  return best === null ? null : { signature: best.signature, slot: best.slot };
}

/** Second stage: name the transaction on rows the tape already wrote. */
export async function enrichPending(): Promise<void> {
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

    // One transaction is one fill's transaction. Attributing it to a second row would be a guess
    // dressed as evidence, so a claimed signature is spent and the other row stays unnamed.
    const claimed = new Set<string>();

    for (const row of rows) {
      if (patched >= MAX_PATCHES) return;

      const at = Date.parse(row.block_time) / 1000;
      if (!Number.isFinite(at)) continue;

      const match = matchFill({ usdMicro: row.usd_delta, at }, transactions, wallet);
      if (!match || claimed.has(match.signature)) continue;

      // The row is keyed on (trade_id, block_time), because a keeper can fill one order in parts and
      // each part is its own row. So the filter has to name the whole key: trade_id alone would
      // sweep up the other parts, set one signature on all of them, and answer a conflict every
      // time, which would leave every split order permanently unnamed.
      //
      // signature=is.null is the second half of the same thought: another pass may have named this
      // row between the read above and this write, and a claim is not worth overwriting.
      const query =
        `/rest/v1/trades?trade_id=eq.${encodeURIComponent(row.trade_id)}` +
        `&block_time=eq.${encodeURIComponent(row.block_time)}` +
        `&wallet=eq.${encodeURIComponent(wallet)}` +
        `&signature=is.null`;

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
      if (res.ok) {
        claimed.add(match.signature);
        patched += 1;
      }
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

/** Which shared clock this file owns. "trades" is the venue poll, not a wallet's history. */
const WINDOW_ID = "trades";

/**
 * Take the ten seconds, or learn that another instance already has them.
 *
 * The memory window above covers one process. A Workers deploy is many processes and none of them
 * outlives the conversation, so the fleet needs one clock, and the database is the clock it already
 * has. The claim is a single UPDATE: `last_attempt < now - ten seconds` is the condition, Postgres
 * serialises the candidates on the row, and only the writer whose condition still holds returns a
 * row. That returned row is the verdict, so two instances cannot both poll on one window.
 *
 * `true` means go. A build with no database is a demo and has only the memory window, and a database
 * that refuses or answers something unreadable means "cannot tell": proceeding costs one poll, while
 * failing closed would freeze the board the day the migration has not run.
 */
export async function claimWindow(now: number): Promise<boolean> {
  const config = env();
  if (!config) return true;

  const since = encodeURIComponent(new Date(now - STALE_MS).toISOString());
  const query = `/rest/v1/refresh_window?id=eq.${WINDOW_ID}&last_attempt=lt.${since}`;

  const res = await fetch(`${config.url}${query}`, {
    method: "PATCH",
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      // The affected rows come back so the winner can be told from the loser. An empty array is the
      // loser: the row was there, and its clock had moved.
      Prefer: "return=representation",
    },
    body: JSON.stringify({ last_attempt: new Date(now).toISOString() }),
    cache: "no-store",
  });

  if (!res.ok) return true;
  const body: unknown = await res.json().catch(() => null);
  if (!Array.isArray(body)) return true;
  return body.length > 0;
}

/**
 * Make the board as fresh as the venue allows, or do nothing.
 *
 * Never throws: a board that cannot be refreshed still renders what the database already holds, and
 * the number of rows is the board's own truth. A refresh in flight is shared rather than repeated,
 * which is what keeps a burst of readers down to one request each for the venue and the chain, and
 * the database claim does the same for a burst of instances.
 */
export async function ensureTradesFresh(now: number = Date.now()): Promise<void> {
  if (running) return running;
  if (!isStale(lastAttempt, now)) return;

  // The memory window is stamped BEFORE the claim is awaited, so a second reader in this process
  // waits on this one instead of racing it to the database for the same ten seconds.
  lastAttempt = now;
  running = (async () => {
    if (!(await claimWindow(now))) return;
    await refreshTrades();
  })()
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

/* ------------------------------------------------------------------ one wallet */

/** One fill as a reader reads it: what was bought, how big, when. */
export type WalletFill = {
  marketId: string;
  side: "yes" | "no";
  /** Signed micro USD: negative when the wallet paid, which is every buy. */
  usdMicro: string;
  /** ISO timestamp, as PostgREST returns it. */
  at: string;
  /** The transaction behind the fill, once the chain pass has named one. */
  signature: string | null;
};

const FILL_LIMIT = 20;

/**
 * A wallet's fills as rows, dropping anything a screen cannot print.
 *
 * The tape's writer already refuses a fill with no wallet or no size, so this is the second gate:
 * a row read back from the table is still untrusted input, and a null side or a missing timestamp
 * would render as "undefined" beside a real amount. Junk is dropped rather than defaulted.
 */
export function parseWalletFills(raw: unknown): WalletFill[] {
  if (!Array.isArray(raw)) return [];
  const out: WalletFill[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const marketId = row.market_id;
    const side = row.side;
    const usd = row.usd_delta;
    const at = row.block_time;
    const signature = row.signature;

    if (typeof marketId !== "string" || !marketId) continue;
    if (side !== "yes" && side !== "no") continue;
    if (typeof usd !== "string" && typeof usd !== "number") continue;
    if (typeof at !== "string" || !at) continue;

    out.push({
      marketId,
      side,
      usdMicro: String(usd),
      at,
      signature: typeof signature === "string" && signature ? signature : null,
    });
  }
  return out;
}

/**
 * The fills behind one board row, newest first.
 *
 * An unconfigured build answers an empty list rather than throwing: the sheet has to render
 * something, and "no fills" is the truth when there is no table to read.
 */
export async function getWalletFills(wallet: string, limit: number = FILL_LIMIT): Promise<WalletFill[]> {
  const config = env();
  if (!config) return [];

  const query =
    `/rest/v1/trades?select=market_id,side,usd_delta,block_time,signature` +
    `&wallet=eq.${encodeURIComponent(wallet)}&order=block_time.desc&limit=${Math.max(1, Math.min(limit, 50))}`;
  const res = await fetch(`${config.url}${query}`, {
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`The fills read answered ${res.status}.`);
  return parseWalletFills(await res.json());
}

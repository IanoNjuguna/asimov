// A wallet's own history, read from the chain instead of the venue.
//
// The portfolio shows Jupiter's book. What actually happened in the wallet (a deposit, a claim
// payout, a transaction that failed) exists nowhere in this app. Alchemy answers it in one call:
// getTransactionsForAddress with transactionDetails "full", up to 100 transactions, newest first.
//
// Server only: the endpoint carries the key.
import { JUPUSD_MINT, USDC_MINT } from "@/lib/jup";
import { RpcError, rpcCall } from "@/lib/rpc";

/** One line of history. Trimmed to the fields the portfolio reads, because the raw objects are huge. */
export type Receipt = {
  signature: string;
  /** Unix seconds. null when the node did not report one, which happens on very old transactions. */
  blockTime: number | null;
  failed: boolean;
  /** The node's own words when the transaction failed. */
  error?: string;
  /** USDC moved by this wallet, in micro units. null when the transaction carries no token table. */
  usdcDelta: string | null;
  /**
   * JUPUSD moved by this wallet, in micro units.
   *
   * The venue settles in this mint, not in the one the stake left as, so a sale or a claim shows
   * nothing at all in `usdcDelta` and the history line reads as if no money moved.
   */
  jupusdDelta: string | null;
};

type TokenBalance = {
  accountIndex?: number;
  mint?: string;
  owner?: string;
  uiTokenAmount?: { amount?: string };
};

/** The parts of a full transaction this file reads. Everything else is ignored on purpose. */
export type FullTransaction = {
  slot?: number;
  blockTime?: number | null;
  transaction?: { signatures?: string[]; message?: { accountKeys?: { pubkey?: string }[] } };
  meta?: {
    err?: unknown;
    preTokenBalances?: TokenBalance[] | null;
    postTokenBalances?: TokenBalance[] | null;
  } | null;
};

const micro = (entry: TokenBalance): bigint => {
  const amount = entry.uiTokenAmount?.amount ?? "0";
  return /^\d+$/.test(amount) ? BigInt(amount) : BigInt(0);
};

/**
 * Net movement of one token for one owner in one transaction.
 *
 * Owners are matched when the node names them. Some transactions arrive with no owner on any entry,
 * and there the mint alone is the only handle we have; that is still the wallet's own movement in
 * every case this app produces.
 *
 * The mint is a parameter because this app reads two instruments: USDC in a receipt, and JupUSD in
 * a prediction-market fill, which is the token the venue actually moves.
 */
export function tokenMoved(tx: FullTransaction, owner: string, mint: string = USDC_MINT): bigint | null {
  const pre = tx.meta?.preTokenBalances;
  const post = tx.meta?.postTokenBalances;
  if (!pre && !post) return null;

  const entries = [...(pre ?? []), ...(post ?? [])].filter((entry) => entry.mint === mint);
  const named = entries.some((entry) => Boolean(entry.owner));
  const mine = (entry: TokenBalance) => !named || entry.owner === owner;

  const sum = (list: TokenBalance[]) =>
    list.filter((entry) => entry.mint === mint && mine(entry)).reduce((total, entry) => total + micro(entry), BigInt(0));

  return sum(post ?? []) - sum(pre ?? []);
}

/** USDC in minus USDC out for one wallet in one transaction. */
export function usdcMoved(tx: FullTransaction, owner: string): bigint | null {
  return tokenMoved(tx, owner, USDC_MINT);
}

/** A full transaction as one receipt. */
export function toReceipt(tx: FullTransaction, owner: string): Receipt | null {
  const signature = tx.transaction?.signatures?.[0];
  if (!signature) return null;

  const moved = usdcMoved(tx, owner);
  const movedJupusd = tokenMoved(tx, owner, JUPUSD_MINT);
  const failed = Boolean(tx.meta?.err);

  return {
    signature,
    blockTime: typeof tx.blockTime === "number" ? tx.blockTime : null,
    failed,
    ...(failed ? { error: describe(tx.meta?.err) } : {}),
    usdcDelta: moved === null ? null : moved.toString(),
    jupusdDelta: movedJupusd === null ? null : movedJupusd.toString(),
  };
}

const LIMIT = 20;

/** The fallback is a plain node's two calls, which rate limits under load, so it asks for less. */
const FALLBACK_LIMIT = 8;

async function fromAlchemy(owner: string): Promise<Receipt[] | null> {
  let page: { data?: FullTransaction[] };
  try {
    page = await rpcCall<{ data?: FullTransaction[]; paginationToken?: string | null }>(
      "getTransactionsForAddress",
      [
        owner,
        {
          transactionDetails: "full",
          sortOrder: "desc",
          limit: LIMIT,
          // "processed" is refused by the method itself.
          commitment: "confirmed",
          encoding: "jsonParsed",
          // Version 1, not 0. Measured against the twelve largest USDC accounts on mainnet: three
          // of them contain a version 1 transaction, and at 0 the node refuses the entire page with
          // -32015 rather than skipping that transaction. 1 accepts legacy, 0 and 1 (#123).
          maxSupportedTransactionVersion: 1,
        },
      ],
    );
  } catch (e) {
    // -32601 is "no such method": this node is not Alchemy, so take the two-call path instead.
    if (e instanceof RpcError && (e.code === -32601 || e.code === -32602)) return null;
    throw e;
  }

  return (page.data ?? [])
    .map((tx) => toReceipt(tx, owner))
    .filter((receipt): receipt is Receipt => receipt !== null);
}

async function fromPlainNode(owner: string): Promise<Receipt[]> {
  const signatures = await rpcCall<{ signature: string; blockTime?: number | null; err?: unknown }[]>(
    "getSignaturesForAddress",
    [owner, { limit: FALLBACK_LIMIT, commitment: "confirmed" }],
  );

  // Four at a time: a public node refuses a burst of twenty, and this path exists for exactly
  // the case where the private one is not in play.
  const receipts: Receipt[] = [];
  for (let i = 0; i < signatures.length; i += 4) {
    const batch = signatures.slice(i, i + 4);
    const fetched = await Promise.all(
      batch.map(({ signature }) =>
        rpcCall<FullTransaction | null>("getTransaction", [
          signature,
          // Same ceiling as the call above: one version 1 transaction must not cost the page.
          { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" },
        ]).catch(() => null),
      ),
    );

    fetched.forEach((tx, index) => {
      const found = tx ? toReceipt(tx, owner) : null;
      const receipt = found ?? {
        signature: batch[index].signature,
        blockTime: batch[index].blockTime ?? null,
        failed: Boolean(batch[index].err),
        usdcDelta: null,
        jupusdDelta: null,
      };
      receipts.push(receipt);
    });
  }

  return receipts;
}

/**
 * The wallet's last twenty transactions. One call on Alchemy, two calls per transaction on a
 * node without the method, and the same receipt shape either way.
 */
export async function getReceipts(owner: string): Promise<Receipt[]> {
  const alchemy = await fromAlchemy(owner);
  return alchemy ?? fromPlainNode(owner);
}

/** Instruction errors arrive as objects. The screen needs a sentence. */
function describe(err: unknown): string {
  if (typeof err === "string") return err;
  if (typeof err === "object" && err !== null) {
    const json = JSON.stringify(err);
    return json.length > 120 ? `${json.slice(0, 120)}...` : json;
  }
  return "the transaction failed";
}

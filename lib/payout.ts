// Did the money actually arrive?
//
// After a claim the app trusts payoutAmountUsd from the venue. Nothing checked that the USDC landed,
// or that it was the amount promised. Alchemy's account archive answers it directly:
// getBalanceByOwnerAtSlot sums a wallet's balance of one mint at one slot, already aggregated across
// every token account it held. Mainnet only, by name or positionally, coverage from July 2025.
//
// The claim's own transaction supplies the slot, so the read is "this wallet at the slot before the
// claim" against "this wallet at the slot of the claim". No block time to slot mapping needed.
import { USDC_MINT } from "@/lib/jup";
import { RpcError, rpcCall } from "@/lib/rpc";

export type PayoutCheck =
  /** What moved equals what the venue promised, in micro USDC. */
  | { verdict: "matches"; arrived: string }
  /** It does not, and the screen should say both numbers. */
  | { verdict: "differs"; arrived: string; expected: string }
  /** The transaction failed on chain, so nothing moved. */
  | { verdict: "failed"; note: string }
  /** The chain cannot be asked: not confirmed yet, no archive, another network. Silent on screen. */
  | { verdict: "unavailable"; note: string };

/** Codes that mean "this endpoint cannot answer a historical question", not "something broke". */
const UNREADABLE = new Set([-32600, -32601, -32602, -32020]);

type Transaction = { slot?: number; meta?: { err?: unknown } | null } | null;

/** One wallet's raw balance of a mint at one slot. */
async function balanceAt(owner: string, slot: number): Promise<bigint> {
  const answer = await rpcCall<{ balanceRaw?: string }>("getBalanceByOwnerAtSlot", [
    owner,
    USDC_MINT,
    slot,
    "all",
  ]);

  const raw = answer?.balanceRaw;
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
    throw new Error("the archive returned no balance for that slot");
  }
  return BigInt(raw);
}

/**
 * The payout, measured in the wallet rather than taken from the venue.
 *
 * `expected` is the venue's figure in micro USDC, not dollars, because that is the unit the rest of
 * the app carries and the one the token itself uses.
 */
export async function checkPayout(
  owner: string,
  signature: string,
  expected: string,
): Promise<PayoutCheck> {
  let tx: Transaction;
  try {
    tx = await rpcCall<Transaction>("getTransaction", [
      signature,
      // 1, not 0: a claim is a version 1 transaction on any wallet the fee payer did not pin to 0.
      { commitment: "confirmed", maxSupportedTransactionVersion: 1 },
    ]);
  } catch (e) {
    return unreadable(e);
  }

  if (!tx) return { verdict: "unavailable", note: "The chain has not confirmed this claim yet." };
  if (tx.meta?.err) {
    return { verdict: "failed", note: "The claim failed on chain, so no payout moved." };
  }

  const slot = typeof tx.slot === "number" ? tx.slot : null;
  if (slot === null || slot < 1) {
    return { verdict: "unavailable", note: "The node reported no slot for this claim." };
  }

  let before: bigint;
  let after: bigint;
  try {
    [before, after] = await Promise.all([balanceAt(owner, slot - 1), balanceAt(owner, slot)]);
  } catch (e) {
    return unreadable(e);
  }

  const arrived = (after - before).toString();
  return arrived === BigInt(expected).toString()
    ? { verdict: "matches", arrived }
    : { verdict: "differs", arrived, expected };
}

/** A question the chain will not answer is not a failure, and the screen stays quiet about it. */
function unreadable(e: unknown): PayoutCheck {
  if (e instanceof RpcError && e.code !== null && UNREADABLE.has(e.code)) {
    const note =
      e.code === -32600
        ? "Reading a balance at a slot works on Solana mainnet only."
        : e.code === -32020
          ? "That slot is outside the archive's coverage, so the payout cannot be checked."
          : "This endpoint cannot read a balance at a slot, so the payout is unverified.";
    return { verdict: "unavailable", note };
  }

  return {
    verdict: "unavailable",
    note: e instanceof Error ? e.message : "The payout could not be read.",
  };
}

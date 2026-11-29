import { describe, expect, test } from "bun:test";
import { USDC_MINT } from "@/lib/jup";
import type { FullTransaction } from "@/lib/receipts";
import { isStale, matchFill } from "@/lib/trades";

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const AT = 1795926205;

/**
 * A transaction where the wallet's USDC went from `before` to `after`. Micro units, so the delta is
 * `after - before` and the sign is the direction the money moved.
 */
function tx(options: {
  signature: string;
  blockTime?: number | null;
  slot?: number;
  before: string;
  after: string;
  failed?: boolean;
  owner?: string | null;
}): FullTransaction {
  const owner = options.owner === undefined ? WALLET : options.owner;
  const entry = (amount: string) => ({
    mint: USDC_MINT,
    ...(owner === null ? {} : { owner }),
    uiTokenAmount: { amount },
  });

  return {
    ...(options.slot === undefined ? {} : { slot: options.slot }),
    blockTime: options.blockTime === undefined ? AT : options.blockTime,
    transaction: { signatures: [options.signature] },
    meta: {
      ...(options.failed ? { err: { InstructionError: [0, "Custom"] } } : {}),
      preTokenBalances: [entry(options.before)],
      postTokenBalances: [entry(options.after)],
    },
  };
}

const buy = (signature: string, options: Partial<Parameters<typeof tx>[0]> = {}) =>
  tx({ signature, before: "10000000", after: "0", ...options });

describe("isStale", () => {
  test("a board read twice in a second polls once", () => {
    expect(isStale(1_000, 1_500)).toBe(false);
  });

  test("ten seconds is the window, and it is inclusive", () => {
    expect(isStale(1_000, 10_999)).toBe(false);
    expect(isStale(1_000, 11_000)).toBe(true);
  });

  test("a clock that has not moved yet is not stale either", () => {
    expect(isStale(2_000, 1_000)).toBe(false);
  });
});

describe("matchFill", () => {
  const fill = { usdcMicro: "-10000000", at: AT };

  test("the transaction that moved the money is the one named", () => {
    const match = matchFill(fill, [buy("sig-a", { slot: 42 })], WALLET);
    expect(match).toEqual({ signature: "sig-a", slot: 42 });
  });

  test("a slot the node did not report stays null rather than becoming zero", () => {
    expect(matchFill(fill, [buy("sig-a")], WALLET)).toEqual({ signature: "sig-a", slot: null });
  });

  test("a transaction that FAILED is not the fill, even when the amounts line up", () => {
    expect(matchFill(fill, [buy("sig-a", { failed: true })], WALLET)).toBeNull();
  });

  test("the money has to have moved the same way: a buy cannot match USDC coming in", () => {
    const incoming = tx({ signature: "sig-b", before: "0", after: "10000000" });
    expect(matchFill(fill, [incoming], WALLET)).toBeNull();
  });

  test("a fill is not matched to a transaction minutes away from it", () => {
    expect(matchFill(fill, [buy("sig-a", { blockTime: AT + 301 })], WALLET)).toBeNull();
    expect(matchFill(fill, [buy("sig-a", { blockTime: AT - 301 })], WALLET)).toBeNull();
  });

  test("the nearest in time wins", () => {
    const match = matchFill(
      fill,
      [buy("sig-far", { blockTime: AT - 200 }), buy("sig-near", { blockTime: AT + 3 })],
      WALLET,
    );
    expect(match?.signature).toBe("sig-near");
  });

  test("two fills in one second are told apart by size", () => {
    const larger = tx({ signature: "sig-large", before: "25000000", after: "0" });
    const match = matchFill({ usdcMicro: "-24999999", at: AT }, [buy("sig-small"), larger], WALLET);
    expect(match?.signature).toBe("sig-large");
  });

  test("a transaction with no USDC movement is no evidence", () => {
    const flat = tx({ signature: "sig-flat", before: "500", after: "500" });
    expect(matchFill(fill, [flat], WALLET)).toBeNull();
  });

  test("a transaction with no token table at all is no evidence either", () => {
    const noMeta: FullTransaction = { blockTime: AT, transaction: { signatures: ["sig-x"] }, meta: null };
    expect(matchFill(fill, [noMeta], WALLET)).toBeNull();
  });

  test("nothing to match is null, not a throw", () => {
    expect(matchFill(fill, [], WALLET)).toBeNull();
  });
});

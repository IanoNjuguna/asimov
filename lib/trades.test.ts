import { describe, expect, test, afterEach } from "bun:test";
import { JUPUSD_MINT, USDC_MINT } from "@/lib/jup";
import type { FullTransaction } from "@/lib/receipts";
import { enrichPending, isStale, matchFill } from "@/lib/trades";

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const AT = 1795926205;

/**
 * A transaction where the wallet's balance of `mint` went from `before` to `after`. Micro units, so
 * the delta is `after - before` and the sign is the direction the money moved. The default mint is
 * JupUSD because that is what the venue actually moves.
 */
function tx(options: {
  signature: string;
  blockTime?: number | null;
  slot?: number;
  before: string;
  after: string;
  failed?: boolean;
  owner?: string | null;
  mint?: string;
}): FullTransaction {
  const owner = options.owner === undefined ? WALLET : options.owner;
  const mint = options.mint ?? JUPUSD_MINT;
  const entry = (amount: string) => ({
    mint,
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
  const fill = { usdMicro: "-10000000", at: AT };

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
    const match = matchFill({ usdMicro: "-24999999", at: AT }, [buy("sig-small"), larger], WALLET);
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

  test("the amount decides and the clock breaks a tie, because two fills in a minute share a time", () => {
    const exactButOlder = tx({ signature: "sig-exact", before: "10000000", after: "0", blockTime: AT - 40 });
    const offButNearer = tx({ signature: "sig-off", before: "10800000", after: "0", blockTime: AT + 1 });
    expect(matchFill(fill, [exactButOlder, offButNearer], WALLET)?.signature).toBe("sig-exact");
  });

  test("a transaction that moved a different amount is a different fill", () => {
    // Measured: a 452.03 sell against a 125.00 buy of the same wallet in the same minute.
    const wrongSize = tx({ signature: "sig-other", before: "125000000", after: "0" });
    expect(matchFill({ usdMicro: "452029640", at: AT }, [wrongSize], WALLET)).toBeNull();
  });

  test("the fill's own amount is admitted even when the wallet paid a little more than quoted", () => {
    // Measured drift on a real fill: the tape said 118.82, the wallet's transaction moved 125.00.
    const paidMore = tx({ signature: "sig-close", before: "125000000", after: "0" });
    expect(matchFill({ usdMicro: "-118817999", at: AT }, [paidMore], WALLET)?.signature).toBe("sig-close");
  });

  test("the venue moves JupUSD, so a USDC payment is not the fill", () => {
    const usdcOnly = tx({ signature: "sig-usdc", before: "10000000", after: "0", mint: USDC_MINT });
    expect(matchFill(fill, [usdcOnly], WALLET)).toBeNull();
  });

  test("nothing to match is null, not a throw", () => {
    expect(matchFill(fill, [], WALLET)).toBeNull();
  });
});

/* ------------------------------------------------------------------ the write */

const realFetch = globalThis.fetch;
let requests: { url: string; method: string }[] = [];

const AT_ISO = "2026-11-29T04:54:39+00:00";
const AT_SECONDS = Math.floor(Date.parse(AT_ISO) / 1000);

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

const pending = (trade_id: string, block_time: string) => ({
  trade_id,
  wallet: WALLET,
  usd_delta: "-10000000",
  block_time,
});

/**
 * The board's three reads in one stub: the pending rows, the wallet's transactions, and the write.
 * Anything else (the venue's tape is not reached here) answers with nothing to do.
 */
function board(rows: unknown[], transactions: FullTransaction[]) {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";

  globalThis.fetch = ((input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    requests.push({ url, method });
    if (url.includes("/rest/v1/trades") && method === "PATCH") {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url.includes("/rest/v1/trades")) return json(rows);
    return json({ result: { data: transactions } });
  }) as unknown as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  requests = [];
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

describe("enrichPending", () => {
  test("the write names the row by its whole key, and only if it is still unnamed", async () => {
    board([pending("order-1", AT_ISO)], [buy("sig-a", { blockTime: AT_SECONDS, slot: 7 })]);
    await enrichPending();

    const patches = requests.filter((r) => r.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(patches[0].url).toContain(`trade_id=eq.order-1`);
    // (trade_id, block_time) is the key: one order filled in parts is several rows, and trade_id
    // alone would write the same signature onto all of them.
    expect(patches[0].url).toContain(`block_time=eq.${encodeURIComponent(AT_ISO)}`);
    expect(patches[0].url).toContain(`wallet=eq.${WALLET}`);
    expect(patches[0].url).toContain("signature=is.null");
  });

  test("one transaction is one fill's: the second row of the same size stays unnamed", async () => {
    board(
      [pending("order-1", AT_ISO), pending("order-2", "2026-11-29T04:53:39+00:00")],
      [buy("sig-a", { blockTime: AT_SECONDS })],
    );
    await enrichPending();

    expect(requests.filter((r) => r.method === "PATCH")).toHaveLength(1);
  });
});

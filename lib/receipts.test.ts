import { afterEach, describe, expect, test } from "bun:test";
import { getReceipts, toReceipt, usdcMoved, type FullTransaction } from "@/lib/receipts";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const JUPUSD = "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD";
const OTHER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
function stub(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

/**
 * A node that answers the methods it has and refuses the rest with -32601, which is what a plain
 * node does to an Alchemy only method.
 */
function plainNode(handlers: Record<string, (params: unknown[]) => unknown>) {
  stub(async (_input, init) => {
    const { method, params } = JSON.parse(String(init?.body));
    const handler = handlers[method];
    if (!handler) {
      return new Response(
        JSON.stringify({ error: { code: -32601, message: "Method not found" } }),
        { headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: handler(params) }));
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

const tx = (over: Partial<FullTransaction> = {}): FullTransaction => ({
  blockTime: 1_800_000_000,
  transaction: { signatures: ["5sig"] },
  meta: { err: null, preTokenBalances: [], postTokenBalances: [] },
  ...over,
});

describe("usdcMoved", () => {
  test("a claim payout is the difference between the two balance tables", () => {
    const claim = tx({
      meta: {
        err: null,
        preTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "0" } }],
        postTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "5000000" } }],
      },
    });
    expect(usdcMoved(claim, OTHER)?.toString()).toBe("5000000");
  });

  test("only this wallet's USDC counts when the node names owners", () => {
    const swap = tx({
      meta: {
        err: null,
        preTokenBalances: [
          { mint: USDC, owner: OTHER, uiTokenAmount: { amount: "1000000" } },
          { mint: USDC, owner: "pool", uiTokenAmount: { amount: "900000000" } },
        ],
        postTokenBalances: [
          { mint: USDC, owner: OTHER, uiTokenAmount: { amount: "4000000" } },
          { mint: USDC, owner: "pool", uiTokenAmount: { amount: "897000000" } },
        ],
      },
    });
    expect(usdcMoved(swap, OTHER)?.toString()).toBe("3000000");
  });

  test("with no owner on any entry the mint alone is the handle", () => {
    const unnamed = tx({
      meta: {
        err: null,
        preTokenBalances: [{ mint: USDC, uiTokenAmount: { amount: "9000000" } }],
        postTokenBalances: [{ mint: USDC, uiTokenAmount: { amount: "3000000" } }],
      },
    });
    expect(usdcMoved(unnamed, OTHER)?.toString()).toBe("-6000000");
  });

  test("another mint and another owner change nothing", () => {
    const unrelated = tx({
      meta: {
        err: null,
        preTokenBalances: [{ mint: "JupUSD", owner: OTHER, uiTokenAmount: { amount: "5" } }],
        postTokenBalances: [{ mint: "JupUSD", owner: OTHER, uiTokenAmount: { amount: "9" } }],
      },
    });
    expect(usdcMoved(unrelated, OTHER)?.toString()).toBe("0");
  });

  test("a transaction with no token table says null rather than zero", () => {
    expect(usdcMoved(tx({ meta: { err: null } }), OTHER)).toBeNull();
  });

  test("junk in an amount is not a crash", () => {
    const junk = tx({
      meta: {
        err: null,
        preTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "abc" } }],
        postTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "250000" } }],
      },
    });
    expect(usdcMoved(junk, OTHER)?.toString()).toBe("250000");
  });
});

describe("toReceipt", () => {
  test("a landable transaction becomes a receipt with a time and an amount", () => {
    const receipt = toReceipt(
      tx({
        meta: {
          err: null,
          preTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "0" } }],
          postTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "2500000" } }],
        },
      }),
      OTHER,
    );

    expect(receipt).toEqual({
      signature: "5sig",
      blockTime: 1_800_000_000,
      failed: false,
      usdcDelta: "2500000",
      // The token table is present and JUPUSD is not in it, so the movement is a known zero.
      jupusdDelta: "0",
    });
  });

  test("a sale that settles in JUPUSD still reads as money moved", () => {
    // The shape of a real close: no USDC on either side of the transaction, 4.14 JUPUSD in.
    const receipt = toReceipt(
      tx({
        meta: {
          err: null,
          preTokenBalances: [{ mint: JUPUSD, owner: OTHER, uiTokenAmount: { amount: "0" } }],
          postTokenBalances: [{ mint: JUPUSD, owner: OTHER, uiTokenAmount: { amount: "4142530" } }],
        },
      }),
      OTHER,
    );

    expect(receipt?.usdcDelta).toBe("0");
    expect(receipt?.jupusdDelta).toBe("4142530");
  });

  test("a failed transaction keeps the node's own words", () => {
    const receipt = toReceipt(
      tx({ meta: { err: { InstructionError: [0, "Custom"] }, preTokenBalances: null } }),
      OTHER,
    );

    expect(receipt?.failed).toBe(true);
    expect(receipt?.error).toContain("InstructionError");
    expect(receipt?.usdcDelta).toBeNull();
  });

  test("no signature means no receipt, rather than a blank row", () => {
    expect(toReceipt(tx({ transaction: { signatures: [] } }), OTHER)).toBeNull();
  });

  test("a missing block time is null, not zero", () => {
    expect(toReceipt(tx({ blockTime: undefined }), OTHER)?.blockTime).toBeNull();
  });
});

describe("getReceipts", () => {
  test("a node without the method still answers, two calls per transaction", async () => {
    plainNode({
      getSignaturesForAddress: () => [
        { signature: "5sig", blockTime: 1_800_000_000, err: null },
      ],
      getTransaction: () =>
        tx({
          meta: {
            err: null,
            preTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "0" } }],
            postTokenBalances: [{ mint: USDC, owner: OTHER, uiTokenAmount: { amount: "1000000" } }],
          },
        }),
    });

    const receipts = await getReceipts(OTHER);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({ signature: "5sig", usdcDelta: "1000000", failed: false });
  });

  test("a transaction the node refuses to expand is still a receipt, with no amount", async () => {
    plainNode({
      getSignaturesForAddress: () => [
        { signature: "5sig", blockTime: 1_800_000_000, err: null },
        { signature: "6sig", blockTime: 1_800_000_100, err: { InstructionError: [0, "Custom"] } },
      ],
      // Only the first transaction expands; the second is refused.
      getTransaction: (params) => {
        if (params[0] === "6sig") throw new Error("gone");
        return tx();
      },
    });

    const receipts = await getReceipts(OTHER);
    expect(receipts).toHaveLength(2);
    expect(receipts[1]).toMatchObject({ signature: "6sig", failed: true, usdcDelta: null });
  });

  test("a broken node is a failure, not a quiet fallback", async () => {
    stub(async () => new Response("upstream is down", { status: 503 }));

    await expect(getReceipts(OTHER)).rejects.toThrow();
  });

  test("the Alchemy path is one call and asks for full transactions", async () => {
    let calls = 0;
    let asked: unknown[] = [];
    plainNode({
      getTransactionsForAddress: (params) => {
        calls++;
        asked = params;
        return { data: [tx()], paginationToken: null };
      },
    });

    const receipts = await getReceipts(OTHER);
    expect(calls).toBe(1);
    expect(receipts).toHaveLength(1);
    expect(asked[0]).toBe(OTHER);
    expect(asked[1]).toMatchObject({
      transactionDetails: "full",
      sortOrder: "desc",
      limit: 20,
      // Pinned because version 0 refuses a whole page that contains a version 1 transaction (#123).
      maxSupportedTransactionVersion: 1,
    });
  });
});

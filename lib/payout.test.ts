import { afterEach, describe, expect, test } from "bun:test";
import { checkPayout } from "@/lib/payout";

const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const SIGNATURE = "5".padEnd(64, "H");

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
function stub(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

type Handler = (params: unknown[]) => unknown;

/** A node that answers by method name and refuses the rest, the way a mainnet-only method behaves. */
function node(handlers: Record<string, Handler>, codes: Record<string, number> = {}) {
  stub(async (_input, init) => {
    const { method, params } = JSON.parse(String(init?.body));

    // A stubbed error outranks a stubbed answer, which is how the archive's refusals are staged.
    const code = codes[method];
    if (code !== undefined) {
      return new Response(JSON.stringify({ error: { code, message: "refused" } }));
    }

    const handler = handlers[method];
    if (!handler) {
      return new Response(
        JSON.stringify({ error: { code: -32601, message: "Method not found" } }),
      );
    }
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: handler(params) }));
  });
}

const landed = (slot = 100) => ({ slot, meta: { err: null } });

/** Balances keyed by slot, so the assertion is about which two slots were read. */
const balances = (table: Record<number, string>): Handler => (params) => {
  const slot = Number(params[2]);
  const raw = table[slot];
  if (raw === undefined) throw new Error(`no balance staged for slot ${slot}`);
  return { wallet: OWNER, mint: "mint", balance: "0", balanceRaw: raw, decimals: 6, slot };
};

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("checkPayout", () => {
  test("the two slots read are the claim's slot and the one before it", async () => {
    const seen: number[] = [];
    node({
      getTransaction: () => landed(500),
      getBalanceByOwnerAtSlot: (params) => {
        seen.push(Number(params[2]));
        return {
          balanceRaw: Number(params[2]) === 499 ? "1000000" : "6000000",
          slot: Number(params[2]),
        };
      },
    });

    const outcome = await checkPayout(OWNER, SIGNATURE, "5000000");
    expect(outcome).toEqual({ verdict: "matches", arrived: "5000000" });
    expect(seen.sort()).toEqual([499, 500]);
  });

  test("a payout that matches the venue's figure says nothing", async () => {
    node({
      getTransaction: () => landed(),
      getBalanceByOwnerAtSlot: balances({ 99: "0", 100: "2500000" }),
    });

    expect(await checkPayout(OWNER, SIGNATURE, "2500000")).toEqual({
      verdict: "matches",
      arrived: "2500000",
    });
  });

  test("a payout that does not match carries both numbers", async () => {
    node({
      getTransaction: () => landed(),
      getBalanceByOwnerAtSlot: balances({ 99: "0", 100: "1230000" }),
    });

    expect(await checkPayout(OWNER, SIGNATURE, "1250000")).toEqual({
      verdict: "differs",
      arrived: "1230000",
      expected: "1250000",
    });
  });

  test("money that left the wallet is a negative arrival, not a small one", async () => {
    node({
      getTransaction: () => landed(),
      getBalanceByOwnerAtSlot: balances({ 99: "5000000", 100: "2000000" }),
    });

    const outcome = await checkPayout(OWNER, SIGNATURE, "0");
    expect(outcome).toEqual({ verdict: "differs", arrived: "-3000000", expected: "0" });
  });

  test("a claim the chain rejected is a failure, not a mismatch", async () => {
    node({
      getTransaction: () => ({ slot: 100, meta: { err: { InstructionError: [0, "Custom"] } } }),
      getBalanceByOwnerAtSlot: balances({ 99: "0", 100: "0" }),
    });

    const outcome = await checkPayout(OWNER, SIGNATURE, "5000000");
    expect(outcome.verdict).toBe("failed");
    if (outcome.verdict === "failed") expect(outcome.note).toContain("failed on chain");
  });

  test("a signature the chain has not seen is unavailable, not a mismatch", async () => {
    node({ getTransaction: () => null });
    expect((await checkPayout(OWNER, SIGNATURE, "5000000")).verdict).toBe("unavailable");
  });

  test("-32600 reads as mainnet only, which is what it means", async () => {
    node({ getTransaction: () => landed() }, { getBalanceByOwnerAtSlot: -32600 });

    const outcome = await checkPayout(OWNER, SIGNATURE, "5000000");
    expect(outcome.verdict).toBe("unavailable");
    if (outcome.verdict === "unavailable") expect(outcome.note).toContain("mainnet only");
  });

  test("-32020 reads as outside the archive's coverage", async () => {
    node({ getTransaction: () => landed() }, { getBalanceByOwnerAtSlot: -32020 });

    const outcome = await checkPayout(OWNER, SIGNATURE, "5000000");
    expect(outcome.verdict).toBe("unavailable");
    if (outcome.verdict === "unavailable") expect(outcome.note).toContain("archive");
  });

  test("a node that is down is unavailable, never a mismatch", async () => {
    stub(async () => new Response("bad gateway", { status: 502 }));
    expect((await checkPayout(OWNER, SIGNATURE, "5000000")).verdict).toBe("unavailable");
  });
});

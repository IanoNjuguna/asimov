import { afterEach, describe, expect, test } from "bun:test";
import { getSignatureOutcome, waitForSignature } from "@/lib/rpc";

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
function stub(impl: () => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

/** Answers every call with one JSON-RPC result, so the transport is out of the way. */
function answer(result: unknown) {
  stub(async () =>
    new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
}

const status = (confirmationStatus: string, err: unknown = null) => ({
  context: { slot: 1 },
  value: [{ confirmationStatus, err }],
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("getSignatureOutcome", () => {
  test("a confirmed signature is confirmed", async () => {
    answer(status("confirmed"));
    expect(await getSignatureOutcome("sig")).toEqual({ state: "confirmed" });
  });

  test("finalized is confirmed too", async () => {
    answer(status("finalized"));
    expect(await getSignatureOutcome("sig")).toEqual({ state: "confirmed" });
  });

  test("a signature the node has never seen is pending, not failed", async () => {
    answer({ context: { slot: 1 }, value: [null] });
    expect(await getSignatureOutcome("sig")).toEqual({ state: "pending" });
  });

  test("processed is not confirmed yet, because the transaction can still be dropped", async () => {
    answer(status("processed"));
    expect(await getSignatureOutcome("sig")).toEqual({ state: "pending" });
  });

  test("an instruction error is a failure carrying the node's own message", async () => {
    answer(status("confirmed", { InstructionError: [0, "Custom"] }));
    const outcome = await getSignatureOutcome("sig");
    expect(outcome.state).toBe("failed");
    if (outcome.state === "failed") expect(outcome.error).toContain("InstructionError");
  });
});

describe("waitForSignature", () => {
  test("asks again until the node settles it", async () => {
    let calls = 0;
    stub(async () => {
      const value = calls++ === 0 ? [null] : [{ confirmationStatus: "confirmed", err: null }];
      return new Response(JSON.stringify({ result: { context: { slot: 1 }, value } }));
    });

    expect(await waitForSignature("sig", { intervalMs: 1 })).toEqual({ state: "confirmed" });
    expect(calls).toBe(2);
  });

  test("stops at the deadline and says pending rather than guessing", async () => {
    answer({ context: { slot: 1 }, value: [null] });
    expect(await waitForSignature("sig", { timeoutMs: 5, intervalMs: 1 })).toEqual({
      state: "pending",
    });
  });

  test("a failure ends the wait early", async () => {
    let calls = 0;
    stub(async () => {
      calls++;
      return new Response(JSON.stringify({ result: status("confirmed", "AccountInUse") }));
    });

    const outcome = await waitForSignature("sig", { intervalMs: 1 });
    expect(outcome.state).toBe("failed");
    expect(calls).toBe(1);
  });
});

import { afterEach, describe, expect, test } from "bun:test";
import { simulateTransaction } from "@/lib/simulate";

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
function stub(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

function answer(body: unknown, status = 200) {
  stub(async () => new Response(JSON.stringify(body), { status }));
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("simulateTransaction", () => {
  test("a clean simulation is ok", async () => {
    answer({ result: { context: { slot: 1 }, value: { err: null, logs: ["Program log: ok"] } } });
    expect(await simulateTransaction("base64")).toEqual({ verdict: "ok" });
  });

  test("a program's own reason reaches the screen", async () => {
    answer({
      result: {
        context: { slot: 1 },
        value: {
          err: { InstructionError: [2, { Custom: 6001 }] },
          logs: [
            "Program 11111111111111111111111111111111 invoke [1]",
            "Program log: AlreadyClaimed",
            "Program failed to complete",
          ],
        },
      },
    });

    const outcome = await simulateTransaction("base64");
    expect(outcome.verdict).toBe("refused");
    if (outcome.verdict === "refused") expect(outcome.reason).toContain("AlreadyClaimed");
  });

  test("a refusal with no logs still says something a person can read", async () => {
    answer({ result: { context: { slot: 1 }, value: { err: "AccountNotFound", logs: [] } } });

    const outcome = await simulateTransaction("base64");
    expect(outcome.verdict).toBe("refused");
    if (outcome.verdict === "refused") expect(outcome.reason).toBe("AccountNotFound");
  });

  test("an empty answer is unverified, not refused", async () => {
    answer({ result: { context: { slot: 1 }, value: null } });
    const outcome = await simulateTransaction("base64");
    expect(outcome.verdict).toBe("unverified");
  });

  test("a node that does not have the method is unverified, so the claim still proceeds", async () => {
    answer({ error: { code: -32601, message: "Method not found" } });
    const outcome = await simulateTransaction("base64");
    expect(outcome.verdict).toBe("unverified");
    if (outcome.verdict === "unverified") expect(outcome.reason).toContain("Method not found");
  });

  test("a node that is simply down is unverified, not a refusal", async () => {
    stub(async () => new Response("bad gateway", { status: 502 }));
    expect((await simulateTransaction("base64")).verdict).toBe("unverified");
  });

  test("a transport that throws is unverified too", async () => {
    stub(async () => {
      throw new Error("fetch failed");
    });
    const outcome = await simulateTransaction("base64");
    expect(outcome.verdict).toBe("unverified");
    if (outcome.verdict === "unverified") expect(outcome.reason).toContain("fetch failed");
  });

  test("the bytes are simulated unsigned, with a fresh blockhash", async () => {
    let sent: unknown[] = [];
    stub(async (_input, init) => {
      const { params } = JSON.parse(String(init?.body));
      sent = params;
      return new Response(JSON.stringify({ result: { value: { err: null } } }));
    });

    await simulateTransaction("the-unsigned-bytes");

    expect(sent[0]).toBe("the-unsigned-bytes");
    expect(sent[1]).toMatchObject({
      encoding: "base64",
      sigVerify: false,
      replaceRecentBlockhash: true,
    });
  });
});

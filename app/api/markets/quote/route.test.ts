import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { POST } from "@/app/api/markets/quote/route";

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
type Stub = (input: string, init?: RequestInit) => Promise<Response>;
function stub(impl: Stub) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";

const QUESTION = "Will Bitcoin be above 100,000 dollars on 31 December 2026?";
const RULE = "Resolves YES if a single daily close is above 100,000 on a major exchange.";
const IMAGE = "https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png";

/** One request to the route, with the body a caller would send. */
function post(body: Record<string, unknown>) {
  return POST(
    new Request("https://asimov.example/api/markets/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

/** What the route actually handed Panta, captured before the fake quote answers. */
let sent: Record<string, unknown> | null = null;

beforeEach(() => {
  process.env.PANTA_API_KEY = "test-key";
  sent = null;
  stub(async (_input, init) => {
    sent = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        createId: "create-1",
        expectedEventPda: "event-1",
        paymentUsdc: "5000000",
        liquidityInjectionUsdc: "2000000",
        platformRevenueUsdc: "3000000",
        marketType: "standard",
        expiresAt: "2026-11-29T05:00:00Z",
        blockhashExpiryHintSec: 60,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.PANTA_API_KEY;
});

describe("POST /api/markets/quote", () => {
  test("the fee comes back with the session, because the price precedes the signature", async () => {
    const res = await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "crypto" });
    const body = (await res.json()) as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.paymentUsdc).toBe("5000000");
  });

  test("the start time clears Panta's one hour minimum with slack, measured on their clock", async () => {
    const before = Math.floor(Date.now() / 1000);
    await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "crypto" });
    const start = Number(sent?.startTime);
    expect(start).toBeGreaterThanOrEqual(before + 3600);
    // A boundary value loses the race with the round trip; two minutes is the measured margin.
    expect(start).toBeGreaterThanOrEqual(before + 3660);
    expect(Number(sent?.endTime)).toBeGreaterThan(start);
    expect(Number(sent?.resolutionTime)).toBeGreaterThan(Number(sent?.endTime));
  });

  test("a standard market, a global region, and the source the reader typed", async () => {
    await post({
      wallet: WALLET,
      question: QUESTION,
      resolutionRule: RULE,
      category: "crypto",
      source: "https://example.com/rates",
    });
    expect(sent?.marketType).toBe("standard");
    expect(sent?.region).toBe("Global");
    expect(sent?.sourcesOfTruth).toEqual(["https://example.com/rates"]);
  });

  test("a source that is not a URL is replaced, never sent as prose", async () => {
    await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "crypto", source: "the news" });
    expect(sent?.sourcesOfTruth).toEqual(["https://asimov.app"]);
  });

  test("Panta requires an image, so a form with none still quotes with a stand-in", async () => {
    await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "crypto" });
    expect(sent?.imageUrl).toBe(IMAGE);
  });

  test("a title and description are derived from the question when the form sends neither", async () => {
    await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "crypto" });
    expect(String(sent?.title).length).toBeGreaterThan(0);
    expect(String(sent?.description).length).toBeGreaterThan(0);
  });

  test("a question too short to resolve is refused before Panta is asked", async () => {
    const res = await post({ wallet: WALLET, question: "Will it?", resolutionRule: RULE, category: "crypto" });
    expect(res.status).toBe(422);
    expect(sent).toBeNull();
  });

  test("a resolution rule that says nothing is refused too", async () => {
    const res = await post({ wallet: WALLET, question: QUESTION, resolutionRule: "yes", category: "crypto" });
    expect(res.status).toBe(422);
    expect(sent).toBeNull();
  });

  test("a category outside Panta's closed enum is refused, because their 400 is the whole list", async () => {
    const res = await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "weather" });
    expect(res.status).toBe(422);
    expect(sent).toBeNull();
  });

  test("a wallet that is not a Solana address is refused", async () => {
    // 400, not 422: a missing or malformed address is a bad request, while a well-formed body whose
    // fields cannot be priced is unprocessable.
    const res = await post({ wallet: "nope", question: QUESTION, resolutionRule: RULE, category: "crypto" });
    expect(res.status).toBe(400);
    expect(sent).toBeNull();
  });

  test("Panta's own refusal reaches the screen with its message", async () => {
    stub(async () =>
      new Response(JSON.stringify({ code: "AMOUNT_TOO_SMALL", message: "Fee below the minimum" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const res = await post({ wallet: WALLET, question: QUESTION, resolutionRule: RULE, category: "crypto" });
    expect(res.status).toBe(422);
    expect(((await res.json()) as Record<string, unknown>).error).toBe("Fee below the minimum");
  });
});

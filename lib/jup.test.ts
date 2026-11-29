import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { upstream } from "@/lib/api";
import * as jup from "@/lib/jup";

type Sent = { url: string; init: RequestInit };

const originalFetch = globalThis.fetch;
let sent: Sent[] = [];

/** Every request the client makes is answered from here, and recorded. */
function answer(payload: unknown, status = 200): void {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

beforeEach(() => {
  sent = [];
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("the venue client", () => {
  test("an id is encoded before it goes into a path", async () => {
    answer({ marketId: "a/b c?d" });

    await jup.getMarket("a/b c?d");

    expect(sent[0]!.url).toBe("https://api.jup.ag/prediction/v1/markets/a%2Fb%20c%3Fd");
  });

  test("a poll is never served from the memo, and never fills it", async () => {
    answer({ status: "filled" });

    await jup.getOrderStatus("order-1");
    await jup.getOrderStatus("order-1");

    // Two calls, because an order's status is the one thing that must not be remembered.
    expect(sent).toHaveLength(2);
  });

  test("a read inside its ttl is answered once", async () => {
    answer({ marketId: "m1", pricing: {} });

    await jup.getMarket("m1");
    await jup.getMarket("m1");

    expect(sent).toHaveLength(1);
  });

  test("two readers on one cold key both get an answer", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(JSON.stringify({ marketId: "m7" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const [first, second] = await Promise.all([jup.getMarket("m7"), jup.getMarket("m7")]);

    // Two calls, not one: the in-flight promise is deliberately not shared between readers,
    // because on the Worker that promise dies with the request that created it.
    expect(calls).toBe(2);
    expect(second).toEqual(first);
  });

  test("the status a refusal carries is the one the router reads", async () => {
    answer({ error: "nope" }, 403);

    const failure = jup.getMarket("m2").catch((error: unknown) => error);
    const error = await failure;

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("jupiter GET /markets/m2 -> 403");

    // The routes pass this message through `upstream`, which is what turns it into advice.
    const res = upstream(error);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toContain("JUP_API_KEY");
  });
});

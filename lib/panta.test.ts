import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { fromBaseUnits, isConfigured, listMarkets, PantaFailure } from "@/lib/panta";

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
type Stub = (input: string, init?: RequestInit) => Promise<Response>;
function stub(impl: Stub) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  process.env.PANTA_API_KEY = "test-key";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.PANTA_API_KEY;
});

describe("fromBaseUnits", () => {
  test("Panta answers in base units, so six decimals of them are one USDC", () => {
    expect(fromBaseUnits("620000")).toBe("0.62");
    expect(fromBaseUnits(5_000_000)).toBe("5.00");
  });

  test("a value that is not a number reads as zero rather than NaN on the screen", () => {
    expect(fromBaseUnits("lots")).toBe("0.00");
  });
});

describe("isConfigured", () => {
  test("a build with no key says so before it tries to read anything", () => {
    delete process.env.PANTA_API_KEY;
    expect(isConfigured()).toBe(false);
    process.env.PANTA_API_KEY = "test-key";
    expect(isConfigured()).toBe(true);
  });
});

describe("listMarkets", () => {
  test("the key rides in a header, never in the URL", async () => {
    let seen: RequestInit | undefined;
    stub(async (_input, init) => {
      seen = init;
      return json({ items: [], nextCursor: null });
    });

    await listMarkets({ status: "primary", limit: 20, category: "header-test" });
    expect((seen?.headers as Record<string, string>)["X-Api-Key"]).toBe("test-key");
  });

  test("two reads inside the minute are one request", async () => {
    let calls = 0;
    stub(async () => {
      calls += 1;
      return json({ items: [], nextCursor: null });
    });

    await listMarkets({ category: "cache-test" });
    await listMarkets({ category: "cache-test" });
    expect(calls).toBe(1);
  });

  test("a rate limit is one pause and one retry, not an empty screen", async () => {
    let calls = 0;
    stub(async () => {
      calls += 1;
      return calls === 1 ? new Response("", { status: 429 }) : json({ items: [], nextCursor: null });
    });

    const page = await listMarkets({ category: "retry-test" });
    expect(calls).toBe(2);
    expect(page.items).toEqual([]);
  });

  test("a refusal carries Panta's own words and status", async () => {
    stub(async () => json({ code: "unauthorized", message: "Invalid key" }, 401));

    const failure = await listMarkets({ category: "refuse-test" }).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(PantaFailure);
    expect((failure as PantaFailure).status).toBe(401);
    expect((failure as PantaFailure).code).toBe("unauthorized");
  });

  test("a build with no key never reaches the network", async () => {
    delete process.env.PANTA_API_KEY;
    let calls = 0;
    stub(async () => {
      calls += 1;
      return json({ items: [], nextCursor: null });
    });

    await expect(listMarkets({ category: "no-key-test" })).rejects.toBeInstanceOf(PantaFailure);
    expect(calls).toBe(0);
  });
});

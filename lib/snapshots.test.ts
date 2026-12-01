import { afterEach, describe, expect, test } from "bun:test";
import { deltaCents, getRefs24h, maybeSnapshot, parseRefs, showsDelta, snapshotsFrom } from "@/lib/snapshots";

const realFetch = globalThis.fetch;

function stub(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

describe("deltaCents", () => {
  test("a cent is ten thousand micro", () => {
    expect(deltaCents(400_000, 380_000)).toBe(2);
    expect(deltaCents(380_000, 400_000)).toBe(-2);
  });

  test("a movement under a cent rounds away rather than printing a fraction", () => {
    expect(deltaCents(404_000, 400_000)).toBe(0);
    expect(deltaCents(406_000, 400_000)).toBe(1);
  });

  test("nothing under a cent is shown, and a whole cent in either direction is", () => {
    expect(showsDelta(0)).toBe(false);
    expect(showsDelta(1)).toBe(true);
    expect(showsDelta(-1)).toBe(true);
  });
});

describe("parseRefs", () => {
  test("rows become a map keyed by market", () => {
    const refs = parseRefs([
      { market_id: "m1", price_micro: 360000 },
      { market_id: "m2", price_micro: 120000 },
    ]);
    expect(refs.get("m1")).toBe(360000);
    expect(refs.get("m2")).toBe(120000);
  });

  test("a row with no price is dropped, never read as zero", () => {
    expect(parseRefs([{ market_id: "m1" }]).size).toBe(0);
    expect(parseRefs([{ market_id: "m1", price_micro: "cheap" }]).size).toBe(0);
    expect(parseRefs([{ market_id: "m1", price_micro: -1 }]).size).toBe(0);
  });

  test("not a list is not a list", () => {
    expect(parseRefs(null).size).toBe(0);
    expect(parseRefs({ market_id: "m1" }).size).toBe(0);
  });
});

describe("getRefs24h", () => {
  test("no database configured means no refs and no error", async () => {
    expect(await getRefs24h(["m1"])).toEqual(new Map());
  });

  test("it reads the view, once per chunk of ids", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co/";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    const called: string[] = [];
    stub(async (input) => {
      called.push(String(input));
      return new Response(JSON.stringify([{ market_id: "m1", price_micro: "360000" }]), { status: 200 });
    });

    const refs = await getRefs24h(["m1", "m2"]);
    expect(refs.get("m1")).toBe(360000);
    expect(called[0]).toContain("/rest/v1/price_24h");
    expect(called[0]).toContain("market_id=in.(m1,m2)");
    // The trailing slash in the env var must not become a double slash in the URL.
    expect(called[0]).not.toContain("//rest/v1");
  });

  test("an answer that is not ok is an empty map, not a throw", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    stub(async () => new Response("nope", { status: 500 }));
    expect((await getRefs24h(["m1"])).size).toBe(0);
  });

  test("a chunk that throws does not take the other chunks with it", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    const ids = Array.from({ length: 121 }, (_, i) => `m${i}`);
    let call = 0;
    stub(async () => {
      call += 1;
      if (call === 1) throw new Error("network");
      return new Response(JSON.stringify([{ market_id: "m120", price_micro: "100000" }]), { status: 200 });
    });
    const refs = await getRefs24h(ids);
    expect(refs.get("m120")).toBe(100000);
  });
});

describe("maybeSnapshot", () => {
  test("the first call writes, the second inside five minutes does not", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    let posts = 0;
    stub(async (_input, init) => {
      if (init?.method === "POST") posts += 1;
      return new Response("", { status: 201 });
    });

    await maybeSnapshot([{ marketId: "m1", priceMicro: 360000 }]);
    await maybeSnapshot([{ marketId: "m1", priceMicro: 361000 }]);
    expect(posts).toBe(1);
  });

  test("with no database it does nothing and does not throw", async () => {
    stub(async () => {
      throw new Error("should not be called");
    });
    await maybeSnapshot([{ marketId: "m1", priceMicro: 360000 }]);
  });
});

describe("snapshotsFrom", () => {
  test("every market of every event, once", () => {
    const rows = snapshotsFrom([
      { markets: [{ marketId: "a", pricing: { buyYesPriceUsd: 1 } }, { marketId: "b", pricing: { buyYesPriceUsd: 2 } }] },
      { markets: [{ marketId: "b", pricing: { buyYesPriceUsd: 2 } }] },
    ]);
    expect(rows).toEqual([
      { marketId: "a", priceMicro: 1 },
      { marketId: "b", priceMicro: 2 },
    ]);
  });
});

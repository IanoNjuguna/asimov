import { afterEach, describe, expect, test } from "bun:test";
import { getWalletFills, parseWalletFills } from "@/lib/trades";

const realFetch = globalThis.fetch;
let calls: string[] = [];

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
function stub(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

afterEach(() => {
  globalThis.fetch = realFetch;
  calls = [];
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

const fill = {
  market_id: "POLY-7052169-1",
  side: "yes",
  usd_delta: "-53000000",
  block_time: "2026-11-29T04:54:39+00:00",
  signature: null,
};

describe("parseWalletFills", () => {
  test("a fill keeps its market, side, size and time", () => {
    const [row] = parseWalletFills([fill]);
    expect(row).toEqual({
      marketId: "POLY-7052169-1",
      side: "yes",
      usdMicro: "-53000000",
      at: "2026-11-29T04:54:39+00:00",
      signature: null,
    });
  });

  test("an unnamed transaction is null, not an empty string", () => {
    expect(parseWalletFills([{ ...fill, signature: "" }])[0].signature).toBeNull();
  });

  test("a named transaction survives as the signature it is", () => {
    expect(parseWalletFills([{ ...fill, signature: "5xY" }])[0].signature).toBe("5xY");
  });

  test("a side other than yes or no is dropped rather than printed", () => {
    expect(parseWalletFills([{ ...fill, side: "maybe" }])).toHaveLength(0);
    expect(parseWalletFills([{ ...fill, side: null }])).toHaveLength(0);
  });

  test("a row with no market, no size or no time is dropped", () => {
    expect(parseWalletFills([{ ...fill, market_id: "" }])).toHaveLength(0);
    expect(parseWalletFills([{ ...fill, usd_delta: null }])).toHaveLength(0);
    expect(parseWalletFills([{ ...fill, block_time: "" }])).toHaveLength(0);
  });

  test("junk in the middle does not cost the rows around it", () => {
    const rows = parseWalletFills([null, fill, 7, { ...fill, side: "no" }, "nope"]);
    expect(rows.map((r) => r.side)).toEqual(["yes", "no"]);
  });

  test("a body that is not a list is no fills, not a crash", () => {
    expect(parseWalletFills({ error: "nope" })).toEqual([]);
    expect(parseWalletFills(null)).toEqual([]);
  });

  test("a numeric delta is carried as a string so big values keep every digit", () => {
    expect(parseWalletFills([{ ...fill, usd_delta: -53000000 }])[0].usdMicro).toBe("-53000000");
  });
});

describe("getWalletFills", () => {
  test("an unconfigured build reads nothing and asks nobody", async () => {
    stub((input) => {
      calls.push(String(input));
      return json([]);
    });
    expect(await getWalletFills("4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P")).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  test("the read is aimed at one wallet, newest first", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    stub((input) => {
      calls.push(String(input));
      return json([fill]);
    });

    const rows = await getWalletFills("4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P");
    expect(rows).toHaveLength(1);
    expect(calls[0]).toContain("/rest/v1/trades?");
    expect(calls[0]).toContain("wallet=eq.4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P");
    expect(calls[0]).toContain("order=block_time.desc");
  });

  test("a refusal is an error, because no fills and cannot read are different facts", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    stub(() => json({ message: "nope" }, 401));

    await expect(getWalletFills("4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P")).rejects.toThrow("401");
  });

  test("the limit is clamped, so a caller cannot ask for the whole table", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    stub((input) => {
      calls.push(String(input));
      return json([]);
    });

    await getWalletFills("4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P", 5000);
    expect(calls[0]).toContain("limit=50");
  });
});

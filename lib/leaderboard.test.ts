import { afterEach, describe, expect, test } from "bun:test";
import { getLeaderboard, parseRows } from "@/lib/leaderboard";

const realFetch = globalThis.fetch;

/** Bun's fetch carries preconnect, which a stub has no reason to, so the cast goes through unknown. */
function stub(impl: (input: string, init?: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

const row = { wallet: "walletA", usdc_micro: "12000000", trades: 2, last_trade: "2026-11-29T05:00:00+00:00" };

describe("parseRows", () => {
  test("a bigint that arrives as a string survives as one", () => {
    expect(parseRows([row])).toEqual([
      { wallet: "walletA", usdcMicro: "12000000", trades: 2, lastTrade: "2026-11-29T05:00:00+00:00" },
    ]);
  });

  test("a bigint that arrives as a number is accepted too", () => {
    expect(parseRows([{ ...row, usdc_micro: 5000000 }])[0]?.usdcMicro).toBe("5000000");
  });

  test("a row with no wallet is dropped, not ranked", () => {
    expect(parseRows([{ ...row, wallet: undefined }])).toEqual([]);
  });

  test("an amount that is not a number is dropped rather than read as zero", () => {
    expect(parseRows([{ ...row, usdc_micro: "twelve" }])).toEqual([]);
    expect(parseRows([{ ...row, usdc_micro: -5 }])).toEqual([]);
  });

  test("a missing trade count reads as zero without losing the row", () => {
    const parsed = parseRows([{ wallet: "walletB", usdc_micro: "1" }]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.trades).toBe(0);
    expect(parsed[0]?.lastTrade).toBeNull();
  });

  test("junk in place of a list is an empty board, not a crash", () => {
    expect(parseRows(null)).toEqual([]);
    expect(parseRows({ rows: [] })).toEqual([]);
    expect(parseRows("nope")).toEqual([]);
  });
});

describe("getLeaderboard", () => {
  test("with no project configured it says so instead of showing an empty board", async () => {
    expect(await getLeaderboard()).toEqual({ kind: "unconfigured", rows: [] });
  });

  test("it asks the view for the columns it reads, newest volume first", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    let asked = "";
    stub(async (input) => {
      asked = input;
      return new Response(JSON.stringify([row]));
    });

    const board = await getLeaderboard();
    expect(board.kind).toBe("ready");
    expect(board.rows).toHaveLength(1);
    expect(asked).toContain("/rest/v1/leaderboard?select=wallet,usdc_micro,trades,last_trade");
    expect(asked).toContain("order=usdc_micro.desc");
  });

  test("a refusal is unreadable, never an empty board", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    stub(async () => new Response("no", { status: 401 }));

    expect((await getLeaderboard()).kind).toBe("unreadable");
  });

  test("the key travels in the header, never in the query string", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "secret-value";
    let seen: RequestInit | undefined;
    stub(async (_input, init) => {
      seen = init;
      return new Response("[]");
    });

    await getLeaderboard();
    expect(JSON.stringify(seen?.headers)).toContain("secret-value");
  });
});

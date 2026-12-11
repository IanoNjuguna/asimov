import { describe, expect, test } from "bun:test";
import {
  catalogueUrl,
  createPolyCatalogue,
  parseKeysetPage,
  parseMarketRow,
  toCents,
  toFeedEvent,
} from "@/lib/poly/markets";

const CONDITION = "0x" + "cd".repeat(32);

/** A row shaped like the measured payload: `clobTokenIds` is a JSON string, prices are strings. */
function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "6053357",
    question: "Will the M-PESA levy be repealed by June?",
    conditionId: CONDITION,
    clobTokenIds: '["111","222"]',
    outcomes: ["Yes", "No"],
    outcomePrices: ["0.52", "0.48"],
    volume24hr: "6102245.478",
    endDate: "2026-06-30T12:00:00Z",
    image: "https://example.test/m.png",
    category: "politics",
    ...overrides,
  };
}

describe("parseMarketRow", () => {
  test("the measured shape maps, token ids parsed from the JSON string", () => {
    const market = parseMarketRow(row());
    expect(market?.gammaId).toBe("6053357");
    expect(market?.tokenIds).toEqual(["111", "222"]);
    expect(market?.yesPrice).toBeCloseTo(0.52, 5);
    expect(market?.noPrice).toBeCloseTo(0.48, 5);
  });

  test("outcomes are read by name, not by position", () => {
    const flipped = parseMarketRow(row({ outcomes: ["No", "Yes"], outcomePrices: ["0.48", "0.52"] }));
    expect(flipped?.yesPrice).toBeCloseTo(0.52, 5);
    expect(flipped?.noPrice).toBeCloseTo(0.48, 5);
  });

  test("a row that cannot be traded is dropped, and drops are not throws", () => {
    expect(parseMarketRow(row({ question: undefined }))).toBeNull();
    expect(parseMarketRow(row({ clobTokenIds: '["111"]' }))).toBeNull();
    expect(parseMarketRow(row({ conditionId: "0xabc" }))).toBeNull();
  });
});

describe("parseKeysetPage", () => {
  test("bad rows are skipped and the good ones survive", () => {
    const page = parseKeysetPage({ markets: [row(), row({ id: undefined }), row({ id: "2" })], next_cursor: "c2" });
    expect(page.markets.map((m) => m.gammaId)).toEqual(["6053357", "2"]);
    expect(page.nextCursor).toBe("c2");
  });

  test("an empty cursor is the end of the walk, and a missing markets array is an error", () => {
    expect(parseKeysetPage({ markets: [], next_cursor: "" }).nextCursor).toBeNull();
    expect(() => parseKeysetPage({ data: [] })).toThrow();
    expect(() => parseKeysetPage(null)).toThrow();
  });
});

describe("catalogueUrl", () => {
  test("the page size is the one the API actually honours", () => {
    expect(catalogueUrl(null)).toContain("limit=100");
    expect(catalogueUrl(null)).not.toContain("offset");
    expect(catalogueUrl("c2")).toContain("next_cursor=c2");
  });
});

describe("toCents and toFeedEvent", () => {
  test("a probability becomes the integer the feed prints", () => {
    expect(toCents(0.52)).toBe(52);
    expect(toCents(null)).toBe(0);
    expect(toCents(1.4)).toBe(100);
  });

  test("one question is one feed event holding one market", () => {
    const market = parseMarketRow(row());
    if (!market) throw new Error("fixture did not parse");
    const event = toFeedEvent(market);
    expect(event.eventId).toBe("POLY-6053357");
    expect(event.markets).toHaveLength(1);
    expect(event.markets[0].pricing.buyYesPriceUsd).toBe(52);
    expect(event.metadata.closeTime).toBe("2026-06-30T12:00:00Z");
  });
});

describe("createPolyCatalogue", () => {
  test("the walk follows next_cursor and is held for the window", async () => {
    const seen: string[] = [];
    const load = async (url: string) => {
      seen.push(url);
      if (url.includes("next_cursor=c2")) return { markets: [row({ id: "3" })], next_cursor: null };
      return { markets: [row()], next_cursor: "c2" };
    };

    const catalogue = createPolyCatalogue({ load });
    // Sequential, which is what two page views are. Concurrent callers are deliberately not
    // joined: see the note on `createPolyCatalogue` about promises and workerd requests.
    const first = await catalogue.all();
    const second = await catalogue.all();

    expect(first.map((m) => m.gammaId)).toEqual(["6053357", "3"]);
    expect(second).toBe(first);
    expect(seen).toHaveLength(2);
    expect(seen[0]).not.toContain("next_cursor");
    expect(seen[1]).toContain("next_cursor=c2");
  });

  test("a page that fails does not advance the cursor, and is not held", async () => {
    let calls = 0;
    const load = async () => {
      calls += 1;
      if (calls === 2) throw new Error("boom");
      return { markets: [row()], next_cursor: "c2" };
    };

    const catalogue = createPolyCatalogue({ load });
    expect(await catalogue.all()).toHaveLength(1);
    // Nothing clean was stored, so the next read tries again rather than serving the hole.
    expect(calls).toBe(2);
    await catalogue.all();
    expect(calls).toBeGreaterThan(2);
  });

  test("the walk stops at the page cap instead of following a cursor forever", async () => {
    let calls = 0;
    const catalogue = createPolyCatalogue({
      maxPages: 3,
      load: async () => {
        calls += 1;
        return { markets: [row({ id: String(calls) })], next_cursor: "more" };
      },
    });
    const rows = await catalogue.all();
    expect(rows).toHaveLength(3);
    expect(calls).toBe(3);
  });
});

import { describe, expect, test } from "bun:test";
import { feedPageFrom, orderFor } from "@/lib/poly/feed";
import type { PolyMarket } from "@/lib/poly/markets";

const NOW = Date.parse("2026-12-11T12:00:00Z");

function market(overrides: Partial<PolyMarket> = {}): PolyMarket {
  return {
    gammaId: "1",
    question: "q",
    conditionId: "0x" + "00".repeat(32),
    tokenIds: ["a", "b"],
    yesPrice: 0.5,
    noPrice: 0.5,
    volume24hr: 0,
    closeTime: "2027-01-01T00:00:00Z",
    imageUrl: null,
    category: "politics",
    acceptingOrders: true,
    createdAt: null,
    ...overrides,
  };
}

describe("orderFor", () => {
  test("trending is 24h volume, biggest first", () => {
    const rows = [market({ gammaId: "a", volume24hr: 10 }), market({ gammaId: "b", volume24hr: 900 })];
    expect(orderFor("trending", rows, NOW).map((r) => r.gammaId)).toEqual(["b", "a"]);
  });

  test("live puts markets still taking orders first", () => {
    const rows = [
      market({ gammaId: "closed", volume24hr: 999, acceptingOrders: false }),
      market({ gammaId: "open", volume24hr: 1 }),
    ];
    expect(orderFor("live", rows, NOW)[0].gammaId).toBe("open");
  });

  test("new is listing time, and a row without one sorts last rather than first", () => {
    const rows = [
      market({ gammaId: "old", createdAt: Date.parse("2026-01-01T00:00:00Z") }),
      market({ gammaId: "unknown", createdAt: null }),
      market({ gammaId: "fresh", createdAt: Date.parse("2026-12-10T00:00:00Z") }),
    ];
    expect(orderFor("new", rows, NOW).map((r) => r.gammaId)).toEqual(["fresh", "old", "unknown"]);
  });

  test("a question past its close time is dropped, because it can no longer resolve", () => {
    const rows = [market({ gammaId: "past", closeTime: "2026-12-01T00:00:00Z" }), market({ gammaId: "future" })];
    expect(orderFor("all", rows, NOW).map((r) => r.gammaId)).toEqual(["future"]);
  });
});

describe("feedPageFrom", () => {
  test("category filters, and all does not", () => {
    const rows = [market({ gammaId: "p", category: "politics" }), market({ gammaId: "s", category: "sports" })];
    expect(feedPageFrom(rows, { category: "sports", now: NOW }).events.map((e) => e.eventId)).toEqual(["POLY-s"]);
    expect(feedPageFrom(rows, { now: NOW }).events).toHaveLength(2);
  });

  test("the page is a slice, and hasNext says whether there is more", () => {
    const rows = Array.from({ length: 5 }, (_, i) => market({ gammaId: String(i) }));
    const first = feedPageFrom(rows, { start: 0, limit: 2, now: NOW });
    expect(first.events).toHaveLength(2);
    expect(first.hasNext).toBe(true);
    expect(first.start).toBe(0);

    const last = feedPageFrom(rows, { start: 4, limit: 2, now: NOW });
    expect(last.events).toHaveLength(1);
    expect(last.hasNext).toBe(false);
  });

  test("an empty catalogue is an empty page, not a throw", () => {
    const page = feedPageFrom([], { now: NOW });
    expect(page.events).toEqual([]);
    expect(page.hasNext).toBe(false);
  });
});

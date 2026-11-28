import { describe, expect, test } from "bun:test";
import { FEATURED, closesAt, featuredMarket, heat, isFeatureable, pickFeatured } from "@/lib/featured";
import type { FeedEvent } from "@/lib/jup";

const NOW = Date.parse("2026-11-29T00:00:00Z");
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW + days * DAY).toISOString();
const usd = (n: number) => String(Math.round(n * 1_000_000));

const market = (yes: number, status: "open" | "closed" = "open") => ({
  marketId: `m-${yes}-${status}`,
  title: "a side",
  status,
  result: null,
  pricing: { buyYesPriceUsd: Math.round(yes * 1_000_000), buyNoPriceUsd: Math.round((1 - yes) * 1_000_000) },
});

const event = (over: {
  id: string;
  close?: string | null;
  vol24?: number;
  volAll?: number;
  category?: string;
  markets?: ReturnType<typeof market>[];
}): FeedEvent => ({
  eventId: over.id,
  category: over.category ?? "politics",
  isLive: false,
  volumeUsd: usd(over.volAll ?? 0),
  volume24hr: usd(over.vol24 ?? 0),
  openedAt: null,
  metadata: { title: over.id, imageUrl: "", closeTime: over.close === undefined ? at(2) : over.close },
  markets: over.markets ?? [market(0.5)],
});

describe("the gates", () => {
  test("an event whose close time has passed is never featured", () => {
    const done = event({ id: "done", close: at(-1), vol24: 5_000_000 });
    expect(isFeatureable(done, NOW)).toBe(false);
    expect(pickFeatured([done], 10, NOW)).toEqual([]);
  });

  test("an event with no close time is not featured, because it cannot be shown to be live", () => {
    expect(isFeatureable(event({ id: "unknown", close: null, vol24: 50_000 }), NOW)).toBe(false);
  });

  test("an event beyond the horizon is not featured", () => {
    const far = event({ id: "far", close: at(FEATURED.HORIZON_DAYS + 1), vol24: 999_999 });
    expect(isFeatureable(far, NOW)).toBe(false);
    expect(isFeatureable(event({ id: "near", close: at(FEATURED.HORIZON_DAYS - 1), vol24: 999_999 }), NOW)).toBe(true);
  });

  test("a question settled in all but name is not featured", () => {
    for (const yes of [0.02, 0.09, 0.91, 0.98]) {
      const settled = event({ id: `c${yes}`, vol24: 999_999, markets: [market(yes)] });
      expect(isFeatureable(settled, NOW)).toBe(false);
    }
  });

  test("a market with a decision left is featured, at either edge of the band", () => {
    for (const yes of [0.1, 0.5, 0.9]) {
      const live = event({ id: `c${yes}`, vol24: 999_999, markets: [market(yes)] });
      expect(isFeatureable(live, NOW)).toBe(true);
    }
  });

  test("an event nobody traded is not featured", () => {
    const thin = event({ id: "thin", vol24: 0, volAll: 0 });
    expect(isFeatureable(thin, NOW)).toBe(false);
  });

  test("lifetime volume alone does not stand in for today's trading", () => {
    const yesterday = event({ id: "quiet", vol24: 100, volAll: 5_000_000 });
    expect(isFeatureable(yesterday, NOW)).toBe(false);
  });
});

describe("ordering", () => {
  test("ranked by 24h volume", () => {
    const cards = pickFeatured(
      [
        event({ id: "small", vol24: 6_000, category: "a" }),
        event({ id: "big", vol24: 900_000, category: "b" }),
        event({ id: "mid", vol24: 60_000, category: "c" }),
      ],
      3,
      NOW,
    );
    expect(cards.map((e) => e.eventId)).toEqual(["big", "mid", "small"]);
  });

  test("at equal volume the one resolving sooner comes first", () => {
    const cards = pickFeatured(
      [
        event({ id: "later", vol24: 50_000, close: at(20), category: "a" }),
        event({ id: "sooner", vol24: 50_000, close: at(1), category: "b" }),
      ],
      2,
      NOW,
    );
    expect(cards.map((e) => e.eventId)).toEqual(["sooner", "later"]);
  });

  test("a closed market is not the card's featured side", () => {
    const e = event({
      id: "mixed",
      markets: [market(0.02, "closed"), market(0.55)],
    });
    expect(featuredMarket(e)?.pricing.buyYesPriceUsd).toBe(550_000);
  });
});

describe("spreading the categories", () => {
  test("no two cards of the same kind sit side by side", () => {
    const cards = pickFeatured(
      [
        event({ id: "p1", vol24: 900_000, category: "politics" }),
        event({ id: "p2", vol24: 800_000, category: "politics" }),
        event({ id: "p3", vol24: 700_000, category: "politics" }),
        event({ id: "c1", vol24: 600_000, category: "crypto" }),
        event({ id: "c2", vol24: 500_000, category: "crypto" }),
        event({ id: "s1", vol24: 400_000, category: "sports" }),
      ],
      6,
      NOW,
    );
    expect(cards.map((e) => e.eventId)).toEqual(["p1", "c1", "p2", "c2", "p3", "s1"]);
  });

  test("the loudest event on the feed is still first", () => {
    const cards = pickFeatured(
      [
        event({ id: "quiet", vol24: 10_000, category: "crypto" }),
        event({ id: "loud", vol24: 900_000, category: "crypto" }),
        event({ id: "other", vol24: 20_000, category: "sports" }),
      ],
      3,
      NOW,
    );
    expect(cards[0].eventId).toBe("loud");
  });

  test("with one category left it repeats rather than leaving a hole", () => {
    const cards = pickFeatured(
      [
        event({ id: "p1", vol24: 900_000, category: "politics" }),
        event({ id: "p2", vol24: 800_000, category: "politics" }),
        event({ id: "p3", vol24: 700_000, category: "politics" }),
      ],
      3,
      NOW,
    );
    expect(cards.map((e) => e.eventId)).toEqual(["p1", "p2", "p3"]);
  });
});

describe("the fallback", () => {
  test("when nothing passes, open events still fill the banner", () => {
    const cards = pickFeatured(
      [
        event({ id: "settled", vol24: 900_000, markets: [market(0.97)] }),
        event({ id: "finished", close: at(-2), vol24: 5_000_000 }),
        event({ id: "quiet", vol24: 10, markets: [market(0.4)] }),
      ],
      10,
      NOW,
    );
    expect(cards.map((e) => e.eventId)).toEqual(["settled", "quiet"]);
  });

  test("the close-time gate is never relaxed, even in the fallback", () => {
    const cards = pickFeatured([event({ id: "finished", close: at(-1), vol24: 9_000_000 })], 10, NOW);
    expect(cards).toEqual([]);
  });
});

describe("helpers", () => {
  test("heat prefers 24h and falls back to lifetime", () => {
    expect(heat(event({ id: "a", vol24: 1_000, volAll: 99_000 }))).toBe(1_000);
    expect(heat(event({ id: "b", vol24: 0, volAll: 99_000 }))).toBe(99_000);
  });

  test("a close time that is not a date reads as unknown", () => {
    expect(closesAt(event({ id: "a", close: "not a date" }))).toBe(null);
    expect(closesAt(event({ id: "b", close: null }))).toBe(null);
  });
});

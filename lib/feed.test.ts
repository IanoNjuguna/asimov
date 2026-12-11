import { describe, expect, test } from "bun:test";
import { CATEGORIES, FEED_PAGE, LENSES, isUpcoming } from "@/lib/feed";
import type { FeedEvent } from "@/lib/feed";

/**
 * These keys are in the URL: `?category=politics&lens=new`. Renaming one breaks every link that
 * has been shared and every filter the scroll handler posts back, so they are pinned here.
 */
describe("the feed vocabulary", () => {
  test("the categories are the ones the bar draws, and all is first", () => {
    expect(CATEGORIES.map((c) => c.key)).toEqual([
      "all",
      "crypto",
      "sports",
      "politics",
      "esports",
      "culture",
      "economics",
      "tech",
    ]);
  });

  test("the lenses are the four the control offers", () => {
    expect(LENSES.map((l) => l.key)).toEqual(["trending", "live", "new", "all"]);
  });

  test("a page is forty rows", () => {
    expect(FEED_PAGE).toBe(40);
  });
});

describe("isUpcoming", () => {
  const event = (closeTime: string | null): FeedEvent => ({
    eventId: "e",
    category: "all",
    isLive: false,
    volumeUsd: "0",
    volume24hr: "0",
    openedAt: null,
    metadata: { title: "t", imageUrl: "", closeTime },
    markets: [],
  });

  test("a past close time is not upcoming, and an absent one is", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    expect(isUpcoming(event("2026-12-01T00:00:00Z"), now)).toBe(false);
    expect(isUpcoming(event("2027-01-01T00:00:00Z"), now)).toBe(true);
    expect(isUpcoming(event(null), now)).toBe(true);
  });
});

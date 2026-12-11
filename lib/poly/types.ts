/**
 * What a feed row is, independent of who produced it (#309).
 *
 * These shapes lived in `lib/jup.ts` while one venue answered everything. They are here now so a
 * Polymarket module does not import a Solana API client to find out what a `FeedEvent` is, and so
 * the vocabulary outlives the venue: the card, the grid, the lenses and the URL all keep speaking
 * the same four words.
 *
 * `lib/jup.ts` still re-exports every one of these for the surfaces that read Jupiter today.
 */

export const CATEGORIES = [
  { key: "all", label: "All" },
  { key: "crypto", label: "Crypto" },
  { key: "sports", label: "Sports" },
  { key: "politics", label: "Politics" },
  { key: "esports", label: "Esports" },
  { key: "culture", label: "Culture" },
  { key: "economics", label: "Economy" },
  { key: "tech", label: "Tech" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];

/** How the feed is ordered. */
export const LENSES = [
  { key: "trending", label: "Trending" },
  { key: "live", label: "Live" },
  { key: "new", label: "New" },
  { key: "all", label: "All" },
] as const;

export type LensKey = (typeof LENSES)[number]["key"];

/** What one page holds, and what the grid draws. */
export const FEED_PAGE = 40;

/**
 * The feed needs a market's identity and its prices, nothing else. Asking a venue for whole event
 * objects costs 6.7 MB per forty events; these fields cost 26 KB.
 */
export type FeedMarket = {
  marketId: string;
  title: string;
  status: "open" | "closed" | "cancelled";
  result: "yes" | "no" | null;
  pricing: { buyYesPriceUsd: number; buyNoPriceUsd: number; volume?: number };
};

export type FeedEvent = {
  eventId: string;
  category: string;
  isLive: boolean;
  volumeUsd: string;
  volume24hr: string;
  /** Epoch seconds of the earliest market, or null when the payload omits it. */
  openedAt: number | null;
  metadata: { title: string; imageUrl: string; closeTime: string | null };
  markets: FeedMarket[];
};

export type FeedPage = { events: FeedEvent[]; hasNext: boolean; start: number };

/**
 * Whether an event still has a market worth showing.
 *
 * A close time in the past means the question is decided, even while a venue keeps answering with
 * it. A feed that prints those asks a reader to trade something that can no longer resolve.
 */
export function isUpcoming(event: FeedEvent, now: number = Date.now()): boolean {
  const iso = event.metadata.closeTime;
  if (!iso) return true;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? true : ms > now;
}

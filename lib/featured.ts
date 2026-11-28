import { micro } from "@/lib/format";
import type { FeedEvent, FeedMarket } from "@/lib/jup";

/**
 * What earns a card on the front page.
 *
 * The venue ranks by volume, and so does every aggregator, which is correct: volume is how you
 * know anybody cares. It is also how a slideshow ends up showing a settled question, a match that
 * finished last night and a bet on something happening in 2028, because all three are enormous.
 *
 * So volume stays the RANK and these four gates do the judging. Each one answers a question a
 * reader would ask before tapping:
 *
 *   is it still open?      a market whose close time has passed is not a market
 *   is it still the news?  beyond the horizon it is a futures bet, not this week
 *   is there a decision?   at 95c the outcome is settled in all but name
 *   is anyone trading?     under the floor a card is a placeholder with a picture
 *
 * The numbers are one-line tunable on purpose, and every card that appears can be explained by
 * naming the gate it passed. A weighted score would rank just as well and could not be argued with
 * when it put something strange on screen.
 */
export const FEATURED = {
  /** Days ahead. Past this, an event is a long bet rather than the news. */
  HORIZON_DAYS: 30,
  /** Dollars traded in the last 24h. Below this nobody is at the market. */
  MIN_VOLUME_24H_USD: 5_000,
  /** The featured side must sit inside this band, in dollars, for a decision to remain. */
  MIN_YES_USD: 0.1,
  MAX_YES_USD: 0.9,
} as const;

const DAY_MS = 86_400_000;

/** Epoch ms of the event's close, or null when the payload does not say. */
export function closesAt(event: FeedEvent): number | null {
  const iso = event.metadata.closeTime;
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** Dollars traded in the last 24h, falling back to lifetime volume the way the venue does. */
export function heat(event: FeedEvent): number {
  return micro(event.volume24hr) || micro(event.volumeUsd);
}

/**
 * The market a card speaks for: the one closest to a coin flip, because that is the one with a
 * decision left in it. Ties keep the earlier market, so the choice is stable between renders.
 */
export function featuredMarket(event: FeedEvent): FeedMarket | null {
  const open = event.markets.filter((m) => m.status === "open" && m.result === null);
  const pool = open.length ? open : event.markets;
  if (!pool.length) return null;

  return pool.reduce((best, m) =>
    Math.abs(m.pricing.buyYesPriceUsd - 500_000) < Math.abs(best.pricing.buyYesPriceUsd - 500_000)
      ? m
      : best,
  );
}

/** Every gate, in the order a reader would ask them. */
export function isFeatureable(event: FeedEvent, now: number): boolean {
  const close = closesAt(event);
  if (close === null || close <= now) return false;
  if (close - now > FEATURED.HORIZON_DAYS * DAY_MS) return false;
  if (heat(event) < FEATURED.MIN_VOLUME_24H_USD) return false;

  const market = featuredMarket(event);
  if (!market) return false;
  const yes = market.pricing.buyYesPriceUsd / 1_000_000;
  return yes >= FEATURED.MIN_YES_USD && yes <= FEATURED.MAX_YES_USD;
}

/** Still live, by the only test that never fails a reader: the close time has not passed. */
function isStillOpen(event: FeedEvent, now: number): boolean {
  const close = closesAt(event);
  return close === null || close > now;
}

/** Loudest first, and the sooner a thing resolves the earlier it sits at equal volume. */
function rank(events: FeedEvent[]): FeedEvent[] {
  return [...events].sort((a, b) => {
    const byHeat = heat(b) - heat(a);
    if (byHeat !== 0) return byHeat;
    return (closesAt(a) ?? Number.MAX_SAFE_INTEGER) - (closesAt(b) ?? Number.MAX_SAFE_INTEGER);
  });
}

/**
 * Spread the cards across categories by refusing to place two of the same kind side by side.
 *
 * The first version capped each category at two and appended the overflow, which on a real feed put
 * five bitcoin cards in a row: the cap held for the first pass, and the backfill then readmitted
 * everything it had just excluded. Adjacency is the thing a reader actually feels, so adjacency is
 * what this enforces. Within a category the order is still volume, and the first card is still the
 * loudest event on the feed.
 *
 * When only one category is left to choose from, it repeats rather than leaving a hole.
 */
function interleave(events: FeedEvent[], count: number): FeedEvent[] {
  const remaining = [...events];
  const taken: FeedEvent[] = [];

  while (taken.length < count && remaining.length) {
    const last = taken[taken.length - 1]?.category;
    const next = remaining.findIndex((event) => event.category !== last);
    taken.push(...remaining.splice(next === -1 ? 0 : next, 1));
  }

  return taken;
}

/**
 * The cards, best first.
 *
 * If nothing passes the gates the fallback keeps the banner alive with open events ranked by
 * volume: on a quiet night, a settled-looking card still beats an empty space where the product
 * should be. The close-time gate is never relaxed, because featuring something that has already
 * finished is not a tradeoff, it is wrong.
 */
export function pickFeatured(events: FeedEvent[], count: number, now: number): FeedEvent[] {
  const passing = events.filter((event) => isFeatureable(event, now));
  const pool = passing.length ? passing : events.filter((event) => isStillOpen(event, now));
  return interleave(rank(pool), count);
}

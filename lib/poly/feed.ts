/**
 * The feed page, from the catalogue (#309).
 *
 * `getFeedPage` in `lib/jup.ts` is the contract: `{ events, hasNext, start }`, forty rows, one
 * category filter and one lens. This module answers that call from Polymarket's catalogue so the
 * markets page does not change at all, which is the whole reason the layer is shaped this way.
 *
 * The two venues page differently (offset vs cursor) and rank differently (Jupiter filters, we
 * sort), so the reconciliation is: walk once, filter, order, slice. `start` stays an offset
 * because that is what a URL carries.
 */

import { withDeadline } from "@/lib/upstream";
import type { FeedPage, LensKey } from "./types";
import { FEED_PAGE } from "./types";
import { createPolyCatalogue, toFeedEvent, type PolyMarket } from "./markets";

const READ_TIMEOUT_MS = 15_000;

/**
 * The lenses, applied to rows we already hold.
 *
 * `trending` is 24-hour volume, which is the number the venue publishes and the one the card
 * prints. `live` puts the markets that are still taking orders first, because a closed question
 * that has not resolved yet is a dead end. `new` is listing time. `all` keeps the catalogue's own
 * order, which is the venue's ranking rather than ours.
 */
export function orderFor(lens: LensKey, rows: PolyMarket[], now: number = Date.now()): PolyMarket[] {
  const open = rows.filter((row) => {
    if (!row.closeTime) return true;
    const closes = Date.parse(row.closeTime);
    return Number.isNaN(closes) ? true : closes > now;
  });

  switch (lens) {
    case "trending":
      return [...open].sort((a, b) => b.volume24hr - a.volume24hr);
    case "live":
      return [...open].sort(
        (a, b) => Number(b.acceptingOrders) - Number(a.acceptingOrders) || b.volume24hr - a.volume24hr,
      );
    case "new":
      return [...open].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    default:
      return open;
  }
}

/** The page itself: filter by category, order by lens, slice by offset. Pure, so it is testable. */
export function feedPageFrom(
  rows: readonly PolyMarket[],
  { category = "all", start = 0, limit = FEED_PAGE, lens = "trending", now = Date.now() }: {
    category?: string;
    start?: number;
    limit?: number;
    lens?: LensKey;
    now?: number;
  } = {},
): FeedPage {
  const inCategory = category === "all" ? [...rows] : rows.filter((row) => row.category === category);
  const ordered = orderFor(lens, inCategory, now);
  const page = ordered.slice(start, start + limit);

  return {
    events: page.map(toFeedEvent),
    hasNext: start + limit < ordered.length,
    start,
  };
}

/** One HTTP read of the catalogue, with the deadline every call in this repo carries. */
async function load(url: string): Promise<unknown> {
  const res = await withDeadline(
    READ_TIMEOUT_MS,
    (signal) => fetch(url, { signal, cache: "no-store", headers: { accept: "application/json" } }),
    "polymarket catalogue",
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`polymarket GET ${url} -> ${res.status} ${detail.slice(0, 120)}`);
    throw new Error(`polymarket catalogue -> ${res.status}`.slice(0, 300));
  }
  return res.json();
}

const catalogue = createPolyCatalogue({ load });

/** The same signature the markets page already calls. */
export async function getPolyFeedPage(
  {
    category = "all",
    start = 0,
    limit = FEED_PAGE,
    lens = "trending",
  }: { category?: string; start?: number; limit?: number; lens?: LensKey } = {},
): Promise<FeedPage> {
  const rows = await catalogue.all();
  return feedPageFrom(rows, { category, start, limit, lens: lens as LensKey });
}

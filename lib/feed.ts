/**
 * The feed, in one place (#309).
 *
 * There is one venue. This module is where that sentence is true: the page, the scroll handler and
 * the URL ask for a page and get one from the catalogue, and nothing above this line knows or
 * cares that a Solana API used to answer the same call.
 *
 * The vocabulary is re-exported rather than redefined, so `@/lib/feed` is still the import a
 * component wants.
 */

import { getPolyFeedPage } from "@/lib/poly/feed";
import type { CategoryKey, FeedPage, LensKey } from "@/lib/poly/types";

export { CATEGORIES, FEED_PAGE, LENSES, isUpcoming } from "@/lib/poly/types";
export type {
  CategoryKey,
  FeedEvent,
  FeedMarket,
  FeedPage,
  LensKey,
} from "@/lib/poly/types";

/**
 * One page of the open feed.
 *
 * The signature is kept from the old client on purpose: `start`, `limit`, `category` and `lens`
 * are what the markets page, the scroll handler and the URL already speak, and none of them
 * changes because the venue did.
 */
export async function getFeedPage(
  query: { category?: CategoryKey; start?: number; limit?: number; lens?: LensKey } = {},
): Promise<FeedPage> {
  return getPolyFeedPage(query);
}

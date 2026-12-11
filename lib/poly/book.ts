/**
 * The order book, from the venue's own book endpoint (#309).
 *
 * `GET /book?token_id=<id>` answers ONE token's two sides as `[{ price, size }]` with decimal
 * strings in the 0..1 range. The app's ladder draws one `Orderbook` holding both outcomes, in
 * CENTS, so this module is the one place that conversion happens.
 *
 * The asymmetry is the venue's, not ours: a YES token's bids are people buying Yes. The No side
 * is its own token with its own book, so a two-sided ladder means two reads, and a market that
 * has only ever been quoted on one side is a normal state rather than an error.
 */

import type { Level } from "@/lib/book";

/** What one `/book` answer looks like, as far as this module cares. */
export type ClobBook = {
  bids?: readonly { price?: unknown; size?: unknown }[];
  asks?: readonly { price?: unknown; size?: unknown }[];
};

/**
 * One parsed side, in cents and sizes, sorted best-first.
 *
 * `bids` come back ascending and `asks` descending (or the reverse, depending on the pair), so
 * nothing is assumed about the order they arrive in: the sort is by price and the caller decides
 * which end it wants. Anything that is not a finite pair is dropped, because a `NaN` level draws
 * a full-width bar against nothing.
 */
export function levelsFrom(side: readonly { price?: unknown; size?: unknown }[] | undefined): Level[] {
  if (!Array.isArray(side)) return [];
  const levels: Level[] = [];
  for (const entry of side) {
    const price = Number(entry?.price);
    const size = Number(entry?.size);
    if (!Number.isFinite(price) || !Number.isFinite(size) || size <= 0) continue;
    // 0.52 -> 52 cents. Rounded to the cent the ladder prints, not kept as a float.
    levels.push([Math.round(price * 100), size]);
  }
  return levels.sort((a, b) => b[0] - a[0]);
}

/** The two outcomes as the ladder wants them, one side each, either of which may be empty. */
export function orderbookFrom(yes: ClobBook | null, no: ClobBook | null): { yes: Level[]; no: Level[] } {
  return {
    yes: levelsFrom(yes?.bids),
    no: levelsFrom(no?.bids),
  };
}

/**
 * The best price on one side, or `null` when that side has nothing resting.
 *
 * `null` rather than `0`: a zero printed as a price is a free outcome, and the market screen has
 * a different sentence for "no quotes yet".
 */
export function bestPrice(levels: readonly Level[]): number | null {
  return levels.length > 0 ? levels[0][0] : null;
}

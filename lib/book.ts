// The order book as the ladder draws it.
//
// The venue sends a list of fills, not a list of levels: 73 entries can carry four separate
// entries at 100c and three at 99c. Taking the top five of that list prints five rows that name
// two prices, hides the levels behind them, and scales every bar against the largest single fill
// instead of the size resting at that price.

export type Level = [price: number, size: number];

/**
 * The best `n` price levels, one row each: fills at the same price are summed onto that price,
 * the rows are ordered best-price-first, and anything that is not a finite pair is dropped
 * rather than printed as `NaN¢`.
 */
export function topLevels(levels: readonly Level[], n = 5): Level[] {
  const byPrice = new Map<number, number>();

  for (const [price, size] of levels) {
    if (!Number.isFinite(price) || !Number.isFinite(size)) continue;
    byPrice.set(price, (byPrice.get(price) ?? 0) + size);
  }

  return [...byPrice]
    .sort((a, b) => b[0] - a[0])
    .slice(0, n)
    .map(([price, size]) => [price, size] as Level);
}

/** Everything resting on one side, which is the same number before and after merging. */
export function totalSize(levels: readonly Level[]): number {
  return levels.reduce((sum, [, size]) => (Number.isFinite(size) ? sum + size : sum), 0);
}

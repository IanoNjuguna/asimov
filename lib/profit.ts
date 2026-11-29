// What a wallet is actually up, from the venue's own position book.
//
// The board ranks volume because the tape gives it for free. Profit is a different read: one call
// per wallet to `/positions`, which returns pnlUsdAfterFees on everything the wallet still holds.
//
// Two limits are stated here rather than discovered later:
//   - a position the wallet fully closed does not appear at all, so a wallet that banked its profit
//     and walked away reads as flat;
//   - `realizedPnlUsd` is deliberately NOT added to `pnlUsd`. They describe the same position and
//     the payload does not say whether one already includes the other, so adding both risks counting
//     a fill twice. Ranking on the wrong sign is worse than ranking on the smaller number.
import { getPositions, type JupPosition } from "@/lib/jup";

/** Profit as the rank reads it: signed micro USD, after fees, over the positions the venue lists. */
export type WalletProfit = {
  usdMicro: string;
  /** How many positions the venue listed, which is what the number is measured over. */
  open: number;
  /** How many of those are in the green. */
  winners: number;
};

/** What one market's position contributes to a copy: its name, and today's price for its size. */
export type CopyContext = {
  /** The event, which is what the market is actually about: "Baylor vs. Houston". */
  eventTitle: string | null;
  /** The tradeable name inside it: "Houston", "↓ 55,000". Often terser, sometimes the only title. */
  marketTitle: string | null;
  /** Same contracts at the current mark, in USD. Null when the venue did not price the position. */
  sizeUsd: number | null;
};

const digits = (value: string | null | undefined): bigint => {
  if (typeof value !== "string" || !/^-?\d+$/.test(value.trim())) return BigInt(0);
  return BigInt(value.trim());
};

/**
 * Sum one wallet's positions into the number the board ranks.
 *
 * `pnlUsdAfterFees` where the venue sends it, `pnlUsd` otherwise: the older field is the profit before
 * fees, and a leaderboard that ignores the fee overstates every winner by the entry cost.
 */
export function profitFrom(positions: JupPosition[]): WalletProfit {
  let total = BigInt(0);
  let winners = 0;

  for (const position of positions) {
    const pnl = digits(position.pnlUsdAfterFees ?? position.pnlUsd);
    total += pnl;
    if (pnl > BigInt(0)) winners += 1;
  }

  return { usdMicro: total.toString(), open: positions.length, winners };
}

/**
 * The same contracts at today's mark, which is what a copy costs.
 *
 * `contractsDecimal` is contracts, `markPriceUsd` is a price per contract in micro USD, so the pair
 * is a float. A position the venue has not priced answers null and the sheet falls back to the
 * fill's own notional rather than inventing a size.
 */
export function copySize(contracts: string | null | undefined, markPriceUsd: string | null | undefined): number | null {
  if (typeof contracts !== "string") return null;
  const count = Number.parseFloat(contracts);
  const mark = Number.parseFloat(String(markPriceUsd ?? ""));
  if (!Number.isFinite(count) || !Number.isFinite(mark) || count <= 0 || mark <= 0) return null;
  // mark is micro USD per contract, so the product is micro USD for the lot.
  const usd = (count * mark) / 1e6;
  return usd > 0 ? Math.round(usd * 100) / 100 : null;
}

/** Per market, for the fills sheet: the names to print and the size to prefill. */
export function copyContext(positions: JupPosition[]): Map<string, CopyContext> {
  const byMarket = new Map<string, CopyContext>();
  for (const position of positions) {
    const known = byMarket.get(position.marketId);
    const eventTitle = position.eventMetadata?.title ?? null;
    const marketTitle = position.marketMetadata?.title ?? null;
    const size = copySize(position.contractsDecimal, position.markPriceUsd);

    // The venue can list more than one position per market; the largest is the one a copy means.
    if (!known) {
      byMarket.set(position.marketId, { eventTitle, marketTitle, sizeUsd: size });
      continue;
    }
    if (size !== null && (known.sizeUsd === null || size > known.sizeUsd)) {
      byMarket.set(position.marketId, {
        eventTitle: eventTitle ?? known.eventTitle,
        marketTitle: marketTitle ?? known.marketTitle,
        sizeUsd: size,
      });
    }
  }
  return byMarket;
}

/**
 * A minute of cache per wallet.
 *
 * The venue answers in 0.3 to 1.2 seconds and `lib/jup` serialises calls, so ten wallets on a cold
 * cache is a few seconds of page. A minute is long enough that the second reader pays nothing and
 * short enough that a board is not stale.
 */
const TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: JupPosition[] | null }>();

/** Positions for one wallet, or null when the venue could not be asked. Never throws. */
export async function positionsFor(wallet: string): Promise<JupPosition[] | null> {
  const hit = cache.get(wallet);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  try {
    const positions = await getPositions(wallet);
    cache.set(wallet, { at: Date.now(), value: positions });
    return positions;
  } catch {
    // A wallet the venue will not price is not a board with no profit: the row says so and moves on.
    cache.set(wallet, { at: Date.now(), value: null });
    return null;
  }
}

/** The rank number for one wallet, or null when it could not be read. */
export async function profitFor(wallet: string): Promise<WalletProfit | null> {
  const positions = await positionsFor(wallet);
  return positions === null ? null : profitFrom(positions);
}

/** Test seam: forget the minute. */
export function resetProfitCache(): void {
  cache.clear();
}

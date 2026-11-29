// Price history lives at the venue, not at the aggregator.
//
// Jupiter's Prediction API has no history endpoint (markets/{id}/history 404s, and /trades
// returns one global tape that ignores every filter). But every market payload carries the
// Polymarket identifiers, and Polymarket's public CLOB serves prices-history for the yes
// token with no key. So the chart is keyed by a token id that Jupiter already gave us.

import { getEvent, getMarket, type JupEvent } from "@/lib/jup";

const CLOB = "https://clob.polymarket.com";

export const RANGES = ["1D", "1W", "1M", "ALL"] as const;
export type Range = (typeof RANGES)[number];

export type PricePoint = { t: number; p: number };

/** One outcome's line: what it is called, what it costs now, and how it got there. */
export type Series = {
  marketId: string;
  title: string;
  /** Current yes price in dollars, which is also the order the legend and colours use. */
  value: number;
  points: PricePoint[];
};

/** Fidelity is the bucket width in minutes: 255 points for a day, 116 for all of it. */
const WINDOW: Record<Range, { interval: string; fidelity: number }> = {
  "1D": { interval: "1d", fidelity: 5 },
  "1W": { interval: "1w", fidelity: 60 },
  "1M": { interval: "1m", fidelity: 180 },
  ALL: { interval: "max", fidelity: 1440 },
};

/** Four lines is what a phone plot can carry before it becomes a rainbow. */
const MAX_SERIES = 4;

export function isRange(value: string | null | undefined): value is Range {
  return RANGES.includes(value as Range);
}

/**
 * How wide one point of a range is, in seconds. The chart needs it for the other direction of
 * the same fact: a fresh price belongs inside the current bucket while that bucket is still
 * open, and past it the bucket is closed and the price is a new point.
 */
export function bucketSeconds(range: Range): number {
  return WINDOW[range].fidelity * 60;
}

/** The yes token, whether the payload carries an array or a JSON string of one. */
function yesToken(market: { clobTokenIds?: string[] | string }): string | null {
  const raw = market.clobTokenIds;
  if (Array.isArray(raw)) return raw[0] ?? null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as string[];
      return Array.isArray(parsed) ? (parsed[0] ?? null) : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function clob(token: string, range: Range): Promise<PricePoint[]> {
  const { interval, fidelity } = WINDOW[range];
  const url = `${CLOB}/prices-history?market=${token}&interval=${interval}&fidelity=${fidelity}`;
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) return [];

  const data = (await res.json()) as { history?: PricePoint[] };
  return (data.history ?? []).filter((point) => Number.isFinite(point.t) && Number.isFinite(point.p));
}

export async function getPriceHistory(marketId: string, range: Range): Promise<PricePoint[]> {
  const market = await getMarket(marketId);
  const token = yesToken(market);
  if (!token) return [];
  return clob(token, range);
}

/**
 * Every open outcome of an event that has a history, loudest first. The order is the
 * current price, not the range's last point, so a line keeps its colour when the reader
 * switches range.
 *
 * `known` is the event the caller already fetched. On a keyless upstream every request costs
 * two seconds in the queue, and the market page was paying for this event twice: once to draw
 * the page, once to draw the chart.
 */
export async function getEventSeries(
  eventId: string,
  range: Range,
  known?: JupEvent,
): Promise<Series[]> {
  const event = known ?? (await getEvent(eventId));
  const markets = [...(event.markets ?? [])]
    .filter((m) => m.status === "open" && m.result === null)
    .sort((a, b) => (b.pricing?.volume ?? 0) - (a.pricing?.volume ?? 0))
    .slice(0, MAX_SERIES);

  const lines = await Promise.all(
    markets.map(async (market) => {
      const token = yesToken(market);
      if (!token) return null;
      const points = await clob(token, range);
      if (points.length < 2) return null;
      return {
        marketId: market.marketId,
        title: market.title,
        value: market.pricing.buyYesPriceUsd / 1e6,
        points,
      } satisfies Series;
    }),
  );

  return lines
    .filter((line): line is Series => line !== null)
    .sort((a, b) => b.value - a.value);
}

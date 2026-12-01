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

/**
 * The price below which an outcome is not worth a line, in dollars.
 *
 * A fifty-eight outcome event has fifty of them sitting at half a cent, and volume ranks the dust
 * first because a dust market still trades. Drawing four of those is four identical flat lines and a
 * chart that says nothing. Half a percent is the floor: above it a line has a shape worth reading.
 *
 * The floor yields when it would leave fewer than two lines, because a genuinely near-zero event
 * still deserves its chart, and two is the fewest that can be compared.
 */
const MIN_LINE_VALUE = 0.005;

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

/** The pair of tokens a condition carries, whether the payload sends an array or a JSON string. */
function tokenPair(market: { clobTokenIds?: string[] | string }): string[] {
  const raw = market.clobTokenIds;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

type TokenedMarket = {
  marketId: string;
  conditionId?: string;
  clobTokenIds?: string[] | string;
};

/**
 * Which token is this market's yes side, and it is not always the first one.
 *
 * Jupiter lists one Polymarket condition as several markets: a tennis match arrives as "Kaue
 * Noatto" and "Tadeo Munua", each with the same conditionId and the same pair of tokens. The first
 * outcome is tokens[0] and the second tokens[1], which is the order the venue itself uses for a
 * binary market. Reading tokens[0] for every market is how the chart drew one team's line twice:
 * both outcomes plotted Kaue's price, so both legends read the same number.
 *
 * Position among the markets that share a condition is the only thing that separates them, so that
 * is what this counts. A market with its own condition is alone in its group and takes tokens[0].
 */
export function yesTokenFor(markets: TokenedMarket[], marketId: string): string | null {
  const positions = new Map<string, number>();
  for (const market of markets) {
    const key = market.conditionId || market.marketId;
    const position = positions.get(key) ?? 0;
    positions.set(key, position + 1);
    if (market.marketId !== marketId) continue;
    const tokens = tokenPair(market);
    return tokens[position] ?? tokens[0] ?? null;
  }
  return null;
}

async function clob(token: string, range: Range): Promise<PricePoint[]> {
  const { interval, fidelity } = WINDOW[range];
  const url = `${CLOB}/prices-history?market=${token}&interval=${interval}&fidelity=${fidelity}`;
  // Ten minutes, not one. Every one of these is a Workers KV write on the free plan's 1,000 a
  // day, and one market screen asks for up to four of them: at a minute each, a single reader
  // sitting on a chart spent 240 writes an hour and the whole namespace ran dry before lunch,
  // which put every other chart back on the venue. The series itself is drawn in five-minute
  // buckets and the live end of it comes from /api/prices, so the extra freshness was never
  // visible: the plot redraws from the poll regardless.
  const res = await fetch(url, { next: { revalidate: 600 } });
  if (!res.ok) return [];

  const data = (await res.json()) as { history?: PricePoint[] };
  return (data.history ?? []).filter((point) => Number.isFinite(point.t) && Number.isFinite(point.p));
}

export async function getPriceHistory(marketId: string, range: Range): Promise<PricePoint[]> {
  const market = await getMarket(marketId);
  // The market alone cannot say which half of its condition it is; the event can. A market whose
  // event will not answer falls back to the first token, which is right for a lone binary.
  let token: string | null = null;
  try {
    const event = await getEvent(market.eventId);
    token = yesTokenFor(event.markets ?? [], marketId);
  } catch {
    token = null;
  }
  if (!token) token = tokenPair(market)[0] ?? null;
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
  const open = [...(event.markets ?? [])]
    .filter((m) => m.status === "open" && m.result === null)
    .sort((a, b) => (b.pricing?.volume ?? 0) - (a.pricing?.volume ?? 0));

  // Above the floor first; if that leaves too few to compare, everyone is drawn and the flat lines
  // are the truth about the event rather than an artefact of the filter.
  const above = open.filter((m) => (m.pricing?.buyYesPriceUsd ?? 0) / 1e6 >= MIN_LINE_VALUE);
  const markets = (above.length >= 2 ? above : open).slice(0, MAX_SERIES);

  const lines = await Promise.all(
    markets.map(async (market) => {
      // Ranked against every market of the event, not the four that got drawn: the position within
      // the condition is a property of the event, and a sliced list would renumber it.
      const token = yesTokenFor(event.markets ?? [], market.marketId);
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

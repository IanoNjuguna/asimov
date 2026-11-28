// Price history lives at the venue, not at the aggregator.
//
// Jupiter's Prediction API has no history endpoint (markets/{id}/history 404s, and /trades
// returns one global tape that ignores every filter). But every market payload carries the
// Polymarket identifiers, and Polymarket's public CLOB serves prices-history for the yes
// token with no key. So the chart is keyed by a token id that Jupiter already gave us.

import { getMarket } from "@/lib/jup";

const CLOB = "https://clob.polymarket.com";

export const RANGES = ["1D", "1W", "1M", "ALL"] as const;
export type Range = (typeof RANGES)[number];

export type PricePoint = { t: number; p: number };

/** Fidelity is the bucket width in minutes: 255 points for a day, 116 for all of it. */
const WINDOW: Record<Range, { interval: string; fidelity: number }> = {
  "1D": { interval: "1d", fidelity: 5 },
  "1W": { interval: "1w", fidelity: 60 },
  "1M": { interval: "1m", fidelity: 180 },
  ALL: { interval: "max", fidelity: 1440 },
};

export function isRange(value: string | null | undefined): value is Range {
  return RANGES.includes(value as Range);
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

export async function getPriceHistory(marketId: string, range: Range): Promise<PricePoint[]> {
  const market = await getMarket(marketId);
  const token = yesToken(market);
  if (!token) return [];

  const { interval, fidelity } = WINDOW[range];
  const url = `${CLOB}/prices-history?market=${token}&interval=${interval}&fidelity=${fidelity}`;
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) return [];

  const data = (await res.json()) as { history?: PricePoint[] };
  return (data.history ?? []).filter((point) => Number.isFinite(point.t) && Number.isFinite(point.p));
}

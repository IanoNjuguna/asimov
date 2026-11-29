// What the market page needs to draw a sibling after the tap.
//
// The venue's event payload carries every outcome in full: pricing, rules, Polymarket
// identifiers. Only a slice of it is needed once a row is selected, and the rest is payload
// the client never reads, so it is trimmed on the server before it crosses the boundary.

import type { JupMarket } from "./jup";

/** One outcome, as the page draws it. Prices are micro-dollars, as the venue sends them. */
export type MarketOption = {
  marketId: string;
  title: string;
  status: JupMarket["status"];
  result: JupMarket["result"];
  yes: number;
  no: number;
  sellYes: number;
  sellNo: number;
  rulesPrimary: string;
};

/** A price that is not a finite number is not a price: it becomes 0 rather than `NaN`. */
const micro = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

/**
 * Every outcome of one event, in the venue's order.
 *
 * The order is deliberately not sorted: the strip ranks its own rows for display, and a list
 * that reorders as prices tick would move the row out from under the finger that is tapping it.
 */
export function marketOptions(markets: readonly JupMarket[]): MarketOption[] {
  return markets.map((m) => ({
    marketId: m.marketId,
    title: m.title,
    status: m.status,
    result: m.result,
    yes: micro(m.pricing?.buyYesPriceUsd),
    no: micro(m.pricing?.buyNoPriceUsd),
    sellYes: micro(m.pricing?.sellYesPriceUsd),
    sellNo: micro(m.pricing?.sellNoPriceUsd),
    rulesPrimary: m.rulesPrimary ?? "",
  }));
}

/** The selected outcome, or the first one when the id no longer resolves. */
export function findOption(
  options: readonly MarketOption[],
  id: string,
): MarketOption | undefined {
  return options.find((o) => o.marketId === id) ?? options[0];
}

const FALLBACK_RULE = "Rules are published on the underlying market.";

/**
 * The rules are venue legal text in paragraphs. The first one is the sentence a reader needs
 * before taking a side; the rest is a disclosure, not content.
 */
export function splitRules(
  rulesPrimary: string,
  fallback = FALLBACK_RULE,
): { lead: string; rest: string[] } {
  const paragraphs = (rulesPrimary || fallback)
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (!paragraphs.length) return { lead: fallback, rest: [] };
  const [lead, ...rest] = paragraphs;
  return { lead, rest };
}

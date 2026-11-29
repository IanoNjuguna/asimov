// The venue's tape, mapped to rows.
//
// GET /prediction/v1/trades is the only place the venue says who traded what: twenty fills,
// global, and no filter has any effect (limit and marketId both return the same twenty rows, which
// is why the reader takes no arguments). So this is a rolling window to be polled and
// deduplicated on the venue's own order id, not a query to be aimed at a market.
//
// Each fill carries the wallet, the market, the side, the action, the size and a timestamp. It
// carries no transaction signature and no slot, which is what the second pass over the chain is
// for. Parsing lives here rather than in the reader so it can be tested against a payload without
// a network call.

export type Fill = {
  /** The venue's order id, "order-5167255". Not a transaction signature. */
  tradeId: string;
  wallet: string;
  marketId: string;
  side: "yes" | "no";
  /** Signed micro USD notional: negative when the wallet paid, which is every buy. */
  usdMicro: string;
  /** Unix seconds. */
  at: number;
};

/** The row shape PostgREST takes, which is the table's columns and nothing else. */
export type TradeRow = {
  trade_id: string;
  wallet: string;
  market_id: string;
  side: "yes" | "no";
  usd_delta: string;
  block_time: string;
};

const digits = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return String(Math.trunc(value));
  if (typeof value === "string" && /^\d{1,18}$/.test(value)) return value;
  return null;
};

const nonzero = (value: string): boolean => value.replace(/^0+/, "") !== "";

/**
 * One fill as a row, or null when it cannot be trusted.
 *
 * A row that cannot be trusted is dropped rather than defaulted: a fill with no wallet would rank
 * nobody, and one with no size would rank at zero forever. Also note the sign: `action` decides it,
 * because `amountUsd` is the size of the trade and never carries a direction.
 */
export function toTradeRow(raw: unknown): TradeRow | null {
  if (typeof raw !== "object" || raw === null) return null;
  const fill = raw as Record<string, unknown>;

  const tradeId = fill.id;
  const wallet = fill.ownerPubkey;
  const marketId = fill.marketId;
  const side = fill.side;
  const action = fill.action;
  const at = fill.timestamp;

  if (typeof tradeId !== "string" || !tradeId) return null;
  if (typeof wallet !== "string" || !wallet) return null;
  if (typeof marketId !== "string" || !marketId) return null;
  if (side !== "yes" && side !== "no") return null;
  if (action !== "buy" && action !== "sell") return null;
  if (typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null;

  const size = digits(fill.amountUsd);
  if (size === null || !nonzero(size)) return null;

  const seconds = Math.trunc(at);

  return {
    trade_id: tradeId,
    wallet,
    market_id: marketId,
    side,
    // A buy takes the money out of the wallet. The board sums absolute values, so the ranking does
    // not depend on this, but a net-cash view later would.
    usd_delta: (action === "buy" ? "-" : "") + size,
    block_time: new Date(seconds * 1000).toISOString(),
  };
}

/** Every fill in a tape payload that maps to a row, newest first as the venue sends them. */
export function parseFills(payload: unknown): TradeRow[] {
  const rows = Array.isArray(payload) ? payload : [];
  return rows
    .map(toTradeRow)
    .filter((row): row is TradeRow => row !== null);
}

/** The key the table deduplicates on, mirrored here so a page can drop repeats before it posts. */
export function fillKey(row: TradeRow): string {
  return `${row.trade_id}@${row.block_time}`;
}

/** A page of fills with repeats removed. A split fill has its own timestamp, so it survives. */
export function uniqueFills(rows: TradeRow[]): TradeRow[] {
  const seen = new Set<string>();
  const kept: TradeRow[] = [];
  for (const row of rows) {
    const key = fillKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(row);
  }
  return kept;
}

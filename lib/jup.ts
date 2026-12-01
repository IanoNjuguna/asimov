// Server-only Jupiter Prediction API client.
// Never import from a client component: the API key lives here.

import { createMemo, createScheduler, withDeadline } from "@/lib/upstream";

const BASE = "https://api.jup.ag/prediction/v1";
const KEY = process.env.JUP_API_KEY;

// Keyless upstream allows 0.5 req/s. With a key the burst is fine.
const MIN_GAP_MS = KEY ? 100 : 2200;

export type JupMarket = {
  marketId: string;
  eventId: string;
  title: string;
  status: "open" | "closed" | "cancelled";
  result: "yes" | "no" | null;
  /** Epoch seconds. The earliest of these is when the event actually opened. */
  openTime?: number;
  /** Polymarket identifiers: the only route to this market's price history. */
  conditionId?: string;
  clobTokenIds?: string[] | string;
  closeTime: number;
  rulesPrimary: string;
  pricing: {
    buyYesPriceUsd: number;
    sellYesPriceUsd: number;
    buyNoPriceUsd: number;
    sellNoPriceUsd: number;
    volume?: number;
  };
};

export type JupEvent = {
  eventId: string;
  category: string;
  subcategory: string | null;
  tags: string[];
  isActive: boolean;
  isLive: boolean;
  volumeUsd: string;
  volume24hr: string;
  metadata: {
    title: string;
    subtitle: string;
    slug: string;
    series: string;
    imageUrl: string;
    closeTime: string | null;
  };
  markets: JupMarket[];
};

export type Orderbook = {
  yes: [number, number][];
  no: [number, number][];
};

/** A call that has not answered in this long is a hung socket, and the queue is waiting on it. */
const READ_TIMEOUT_MS = 15_000;
/** Builds and submits read chain state upstream, so they get longer than a plain read. */
const WRITE_TIMEOUT_MS = 20_000;

/** How many answers the memo keeps, and how old an entry has to be to be worth nothing. */
const MEMO_LIMIT = 500;
const MEMO_MAX_AGE_MS = 60_000;

const scheduler = createScheduler({ gapMs: MIN_GAP_MS });

/**
 * Small in-process TTL cache: keeps prices fresh while sparing the upstream limit, and one
 * request per key at a time, so two readers waiting on the same cold key share the answer.
 *
 * A ttl of zero is not "cache forever" and not "cache for no time": it means the caller wants
 * every read fresh, so nothing is stored for it either, and it is never joined to another call.
 * `getOrderStatus` is the caller that needs that, and storing its answers is how the memo used
 * to fill with dead keys.
 */
const memo = createMemo({ limit: MEMO_LIMIT, maxAgeMs: MEMO_MAX_AGE_MS });

/** Ids are opaque and arrive from the venue and from wallets, so they are encoded, not trusted. */
const seg = (id: string): string => encodeURIComponent(id);

/**
 * One HTTP call to the venue, with the two things every caller needs: the key, and a deadline.
 *
 * The deadline is not decoration. Every call shares one queue, so a socket that never answers
 * holds every call behind it; the abort is what turns that into a failure with a name on it.
 */
async function request<T>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  timeoutMs: number,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (KEY) headers["x-api-key"] = KEY;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await withDeadline(
    timeoutMs,
    (signal) =>
      fetch(`${BASE}${path}`, {
        method,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        signal,
      }),
    `jupiter ${method} ${path}`,
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    // Logged, because the page that catches this says only "the feed did not answer", and the log
    // is the one place the status can be read. An intermittent 403 and a hung socket look the same
    // to the reader.
    console.error(`jupiter ${method} ${path} -> ${res.status} ${detail.slice(0, 120)}`);
    throw new Error(`jupiter ${method} ${path} -> ${res.status} ${detail}`.slice(0, 300));
  }
  return (await res.json()) as T;
}

async function jup<T>(path: string, ttlMs: number): Promise<T> {
  return memo.load(`jup:${path}`, ttlMs, () =>
    scheduler.run(() => request<T>("GET", path, READ_TIMEOUT_MS)),
  );
}

export const CATEGORIES = [
  { key: "all", label: "All" },
  { key: "crypto", label: "Crypto" },
  { key: "sports", label: "Sports" },
  { key: "politics", label: "Politics" },
  { key: "esports", label: "Esports" },
  { key: "culture", label: "Culture" },
  { key: "economics", label: "Economy" },
  { key: "tech", label: "Tech" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];

/**
 * The feed needs an event's identity and its markets' prices, nothing else. Asking for
 * whole event objects costs 6.7 MB per forty events; these fields cost 26 KB.
 */
export type FeedMarket = {
  marketId: string;
  title: string;
  status: JupMarket["status"];
  result: JupMarket["result"];
  pricing: { buyYesPriceUsd: number; buyNoPriceUsd: number; volume?: number };
};

export type FeedEvent = {
  eventId: string;
  category: string;
  isLive: boolean;
  volumeUsd: string;
  volume24hr: string;
  /** Epoch seconds of the earliest market, or null when the payload omits it. */
  openedAt: number | null;
  metadata: { title: string; imageUrl: string; closeTime: string | null };
  markets: FeedMarket[];
};

/**
 * How the feed is ordered. Jupiter filters are free; there is no closing-soon filter and
 * no sort, so closing is a state on the card rather than a lens.
 */
export const LENSES = [
  { key: "trending", label: "Trending" },
  { key: "live", label: "Live" },
  { key: "new", label: "New" },
  { key: "all", label: "All" },
] as const;

export type LensKey = (typeof LENSES)[number]["key"];

/** What Jupiter will give in one page, and what jup.ag asks for. */
export const FEED_PAGE = 40;

const MAX_MARKETS = 12;

export function toFeedEvent(e: JupEvent): FeedEvent {
  const markets = (e.markets ?? [])
    .filter((m) => m.status === "open" && m.result === null)
    // The traded ones matter most; the API's order is not a ranking.
    .sort((a, b) => (b.pricing?.volume ?? 0) - (a.pricing?.volume ?? 0))
    .slice(0, MAX_MARKETS)
    .map((m) => ({
      marketId: m.marketId,
      title: m.title,
      status: m.status,
      result: m.result,
      pricing: {
        buyYesPriceUsd: m.pricing.buyYesPriceUsd,
        buyNoPriceUsd: m.pricing.buyNoPriceUsd,
        volume: m.pricing?.volume,
      },
    }));

  const opened = (e.markets ?? [])
    .map((m) => m.openTime)
    .filter((t): t is number => typeof t === "number" && t > 0);

  return {
    eventId: e.eventId,
    category: e.category,
    isLive: Boolean(e.isLive),
    openedAt: opened.length ? Math.min(...opened) : null,
    volumeUsd: e.volumeUsd ?? "0",
    volume24hr: e.volume24hr ?? "0",
    metadata: {
      title: e.metadata.title,
      imageUrl: e.metadata.imageUrl,
      closeTime: e.metadata.closeTime ?? null,
    },
    markets,
  };
}

export type FeedPage = { events: FeedEvent[]; hasNext: boolean; start: number };

/**
 * Whether an event still has a market worth showing.
 *
 * A close time in the past means the question is decided, even while the venue keeps answering
 * with it: the payload's markets say `open` for a while after the bell, and a feed that prints
 * them asks a reader to trade something that can no longer resolve. `featured.ts` gates its cards
 * on the same fact for the same reason.
 */
export function isUpcoming(event: FeedEvent, now: number = Date.now()): boolean {
  const iso = event.metadata.closeTime;
  if (!iso) return true;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? true : ms > now;
}

/**
 * One page of the open feed. Jupiter pages with start and limit and reports hasNext;
 * the first page is what the server renders, the rest are appended on scroll.
 */
export async function getFeedPage(
  {
    category = "all",
    start = 0,
    limit = FEED_PAGE,
    lens = "trending",
  }: { category?: CategoryKey; start?: number; limit?: number; lens?: LensKey } = {},
): Promise<FeedPage> {
  const params = new URLSearchParams({
    includeMarkets: "true",
    start: String(start),
    limit: String(limit),
  });
  if (lens !== "all") params.set("filter", lens);
  if (category !== "all") params.set("category", category);

  const data = await jup<{ data: JupEvent[]; pagination?: { hasNext?: boolean } }>(`/events?${params}`, 20_000);
  const raw = data.data ?? [];
  const now = Date.now();
  const events = raw
    .map(toFeedEvent)
    .filter((e) => e.markets.length > 0 && isUpcoming(e, now));
  return { events, hasNext: data.pagination?.hasNext ?? raw.length === limit, start };
}

/**
 * Full text over every open market. Jupiter returns events, with markets attached, and a
 * pagination.total that tells you how much of the market the query covers.
 */
export async function searchEvents(query: string, limit = 12): Promise<FeedEvent[]> {
  const params = new URLSearchParams({
    query,
    includeMarkets: "true",
    start: "0",
    limit: String(limit),
  });
  const data = await jup<{ data: JupEvent[] }>(`/events/search?${params}`, 30_000);
  const now = Date.now();
  return (data.data ?? [])
    .map(toFeedEvent)
    .filter((e) => e.markets.length > 0 && isUpcoming(e, now));
}

/** The first page, for callers that only want the top of the feed. */
export async function getFeed(category: CategoryKey = "all"): Promise<FeedEvent[]> {
  return (await getFeedPage({ category })).events;
}

export async function getEvent(eventId: string): Promise<JupEvent> {
  return jup<JupEvent>(`/events/${seg(eventId)}`, 15_000);
}

export async function getMarket(marketId: string): Promise<JupMarket> {
  return jup<JupMarket>(`/markets/${seg(marketId)}`, 5_000);
}

export async function getOrderbook(marketId: string): Promise<Orderbook> {
  return jup<Orderbook>(`/orderbook/${seg(marketId)}`, 5_000);
}

/**
 * The tape: the venue's last twenty fills, global, and there is no history endpoint.
 *
 * It takes no filter because none works: `limit` and `marketId` both return the same twenty rows,
 * whatever is sent, so a parameter here would only suggest a query the venue does not answer.
 * Returns the raw payload; `lib/tape.ts` is what decides whether a fill can be trusted.
 */
export async function getTape(): Promise<unknown> {
  const data = await jup<{ data?: unknown }>(`/trades`, 10_000);
  return data?.data ?? [];
}

export async function getTradingStatus(): Promise<{ trading_active: boolean }> {
  return jup<{ trading_active: boolean }>(`/trading-status`, 30_000);
}

/* ------------------------------------------------------------------ trading */
/* Everything below builds unsigned transactions or reads a wallet's book.    */

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const JUPUSD_MINT = "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD";

export type Execution = {
  endpoint: string;
  context: Record<string, unknown>;
};

export type BuiltOrder = {
  transaction: string;
  txMeta: { blockhash: string; lastValidBlockHeight: number };
  execution: Execution;
  requiredSigners?: string[];
  order: {
    orderPubkey: string | null;
    positionPubkey: string;
    userPubkey: string;
    marketId: string;
    isBuy: boolean;
    isYes: boolean;
    contractsMicro: string;
    contractsDecimal: string;
    orderCostUsd: string;
    estimatedTotalFeeUsd: string;
  };
};

export type JupPosition = {
  pubkey: string;
  ownerPubkey: string;
  marketId: string;
  isYes: boolean;
  contractsMicro: string;
  contractsDecimal: string;
  totalCostUsd: string;
  valueUsd: string | null;
  payoutUsd: string;
  pnlUsd: string | null;
  pnlUsdPercent: number | null;
  /**
   * What the venue calls the number a reader wants: profit after fees. The payload carries it and
   * this type did not, which is why nothing ranked by profit until now. All micro USD strings.
   */
  pnlUsdAfterFees?: string | null;
  pnlUsdAfterFeesPercent?: number | null;
  /** Booked profit on a position that was partly sold. Not added to pnlUsd here: see lib/profit. */
  realizedPnlUsd?: string | null;
  /** The two prices a copy needs: contracts held, and what they are worth now. */
  avgPriceUsd?: string | null;
  markPriceUsd?: string | null;
  claimable: boolean;
  claimed: boolean;
  claimedUsd: string;
  marketMetadata?: { title?: string; status?: string; result?: string | null };
  eventMetadata?: { title?: string; category?: string };
};

export type JupOrderStatus = {
  status?: "pending" | "filled" | "failed";
  order?: { contractsMicro?: string; filledContracts?: string; status?: string };
};

/** POST with no cache: order builds and submissions must never be served stale. */
async function jupPost<T>(path: string, body: unknown): Promise<T> {
  return scheduler.run(() => request<T>("POST", path, WRITE_TIMEOUT_MS, body));
}

/** DELETE with a JSON body, which is how the venue builds sells and close-all. */
async function jupDelete<T>(path: string, body: unknown): Promise<T> {
  return scheduler.run(() => request<T>("DELETE", path, WRITE_TIMEOUT_MS, body));
}


export async function buildBuyOrder(input: {
  ownerPubkey: string;
  marketId: string;
  isYes: boolean;
  amountUsd: number;
  mint?: string;
}): Promise<BuiltOrder> {
  return jupPost<BuiltOrder>(`/orders`, {
    ownerPubkey: input.ownerPubkey,
    marketId: input.marketId,
    isYes: input.isYes,
    isBuy: true,
    depositAmount: String(Math.round(input.amountUsd * 1e6)),
    depositMint: input.mint ?? USDC_MINT,
  });
}

export async function executeOrder(input: {
  signedTransaction: string;
  context: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  return jupPost<Record<string, unknown>>(`/execute`, input);
}

export async function getPositions(ownerPubkey: string): Promise<JupPosition[]> {
  const data = await jup<{ data: JupPosition[] }>(
    `/positions?${new URLSearchParams({ ownerPubkey })}`,
    5_000,
  );
  return data.data ?? [];
}

export async function getOrderStatus(orderPubkey: string): Promise<JupOrderStatus> {
  return jup<JupOrderStatus>(`/orders/status/${seg(orderPubkey)}`, 0);
}

export async function buildClaim(positionPubkey: string, ownerPubkey: string) {
  return jupPost<{ transaction: string; position?: { payoutAmountUsd?: string } }>(
    `/positions/${seg(positionPubkey)}/claim`,
    { ownerPubkey },
  );
}

/** Sells every contract of one position. Returns the same shape as an order build. */
export async function buildSell(positionPubkey: string, ownerPubkey: string): Promise<BuiltOrder> {
  return jupDelete<BuiltOrder>(`/positions/${seg(positionPubkey)}`, { ownerPubkey });
}

/** Closes everything open at once: one unsigned sell per position. */
export async function buildCloseAll(
  ownerPubkey: string,
  minSellPriceSlippageBps: number,
): Promise<{ data: BuiltOrder[] }> {
  return jupDelete<{ data: BuiltOrder[] }>(`/positions`, {
    ownerPubkey,
    minSellPriceSlippageBps,
  });
}



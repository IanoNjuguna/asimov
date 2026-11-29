// Server-only Jupiter Prediction API client.
// Never import from a client component: the API key lives here.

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

let queue: Promise<unknown> = Promise.resolve();
let lastAt = 0;

const memo = new Map<string, { at: number; value: unknown }>();

/** Small in-process TTL cache: keeps prices fresh while sparing the upstream limit. */
async function cached<T>(key: string, ttlMs: number, run: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await run();
  memo.set(key, { at: Date.now(), value });
  return value;
}

/** Serialises upstream calls so keyless deployments stay under the rate limit. */
function throttle<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(async () => {
    const wait = Math.max(0, lastAt + MIN_GAP_MS - Date.now());
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    return run();
  });
  queue = next.catch(() => undefined);
  return next;
}

async function jup<T>(path: string, ttlMs: number): Promise<T> {
  return cached(`jup:${path}`, ttlMs, () =>
    throttle(async () => {
      const res = await fetch(`${BASE}${path}`, {
        headers: KEY ? { "x-api-key": KEY } : undefined,
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(
          `jupiter ${path} -> ${res.status} ${await res.text().catch(() => "")}`.slice(0, 300),
        );
      }
      return (await res.json()) as T;
    }),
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
  const events = raw.map(toFeedEvent).filter((e) => e.markets.length > 0);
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
  return (data.data ?? []).map(toFeedEvent).filter((e) => e.markets.length > 0);
}

/** The first page, for callers that only want the top of the feed. */
export async function getFeed(category: CategoryKey = "all"): Promise<FeedEvent[]> {
  return (await getFeedPage({ category })).events;
}

export async function getEvent(eventId: string): Promise<JupEvent> {
  return jup<JupEvent>(`/events/${eventId}`, 15_000);
}

export async function getMarket(marketId: string): Promise<JupMarket> {
  return jup<JupMarket>(`/markets/${marketId}`, 5_000);
}

export async function getOrderbook(marketId: string): Promise<Orderbook> {
  return jup<Orderbook>(`/orderbook/${marketId}`, 5_000);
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
  return throttle(async () => {
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(KEY ? { "x-api-key": KEY } : {}) },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`jupiter ${path} -> ${res.status} ${await res.text().catch(() => "")}`.slice(0, 300));
    }
    return (await res.json()) as T;
  });
}

/** DELETE with a JSON body, which is how the venue builds sells and close-all. */
async function jupDelete<T>(path: string, body: unknown): Promise<T> {
  return throttle(async () => {
    const res = await fetch(`${BASE}${path}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...(KEY ? { "x-api-key": KEY } : {}) },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`jupiter ${path} -> ${res.status} ${await res.text().catch(() => "")}`.slice(0, 300));
    }
    return (await res.json()) as T;
  });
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
  return jup<JupOrderStatus>(`/orders/status/${orderPubkey}`, 0);
}

export async function buildClaim(positionPubkey: string, ownerPubkey: string) {
  return jupPost<{ transaction: string; position?: { payoutAmountUsd?: string } }>(
    `/positions/${positionPubkey}/claim`,
    { ownerPubkey },
  );
}

/** Sells every contract of one position. Returns the same shape as an order build. */
export async function buildSell(positionPubkey: string, ownerPubkey: string): Promise<BuiltOrder> {
  return jupDelete<BuiltOrder>(`/positions/${positionPubkey}`, { ownerPubkey });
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



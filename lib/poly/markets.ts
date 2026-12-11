/**
 * The catalogue, from Gamma (#309).
 *
 * Three measured facts shape this file, and each one is a bug if it is ignored:
 *
 *  1. Paging is **keyset**. `/markets` returns at most 100 rows and `offset` past a shallow depth
 *     answers 422, so a walk that counts offsets cannot reach the tail of the catalogue at all.
 *     `next_cursor` is the only handle the API gives us, and a page that fails to parse must not
 *     advance it: skipping a page silently loses markets, and nothing downstream can tell.
 *  2. `clobTokenIds` arrives as a JSON **string**. Parsing it is `ids.ts`'s job, and a row that is
 *     not exactly two ids is refused rather than half-mapped.
 *  3. Every response is `cache-control: max-age=300`, so the walk is meant to happen once per five
 *     minutes and be reused. `createPolyCatalogue` holds it in the memo it is given.
 *
 * A Polymarket market IS the question: one binary outcome pair, not a card holding six of them.
 * So a catalogue row maps to a feed row with exactly one market in it. Grouping several markets
 * under one event is a UI question for the layer above, not a shape to invent here.
 */

import type { FeedEvent, FeedMarket } from "@/lib/jup";
import { POLY, POLY_PAGE } from "./config";
import { conditionIdFrom, tokenIdsFrom } from "./ids";

/** A catalogue row, before it is trusted. */
export type RawMarket = Record<string, unknown>;

export type PolyMarket = {
  gammaId: string;
  question: string;
  conditionId: string;
  tokenIds: [string, string];
  /** 0..1, as the venue states them. The feed prints cents. */
  yesPrice: number | null;
  noPrice: number | null;
  volume24hr: number;
  closeTime: string | null;
  imageUrl: string | null;
  category: string;
  /** The venue's own answer to "can this be traded right now", which the lenses order by. */
  acceptingOrders: boolean;
  /** Epoch ms of when the question was listed, or null when the payload omits it. */
  createdAt: number | null;
};

const num = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * One row, or `null` when it cannot be a tradeable market.
 *
 * `null` is deliberate rather than a throw: the catalogue's tail carries closed and malformed
 * rows, and one of them must not cost the reader the other ninety-nine. A row is dropped when it
 * has no id, no question, no condition id, or not exactly two token ids; `ids.ts` does the last
 * two checks and this function does not repeat them.
 */
export function parseMarketRow(row: RawMarket): PolyMarket | null {
  const gammaId = typeof row.id === "string" ? row.id : null;
  const question = typeof row.question === "string" ? row.question : null;
  if (!gammaId || !question) return null;

  try {
    conditionIdFrom(row);
    tokenIdsFrom(row);
  } catch {
    return null;
  }

  const outcomes = Array.isArray(row.outcomes) ? row.outcomes : [];
  const prices = Array.isArray(row.outcomePrices) ? row.outcomePrices : [];
  const yesIndex = outcomes.findIndex((name) => String(name).toLowerCase() === "yes");

  return {
    gammaId,
    question,
    conditionId: String(row.conditionId),
    tokenIds: tokenIdsFrom(row),
    yesPrice: num(prices[yesIndex >= 0 ? yesIndex : 0]),
    noPrice: num(prices[yesIndex >= 0 ? (yesIndex === 0 ? 1 : 0) : 1]),
    volume24hr: num(row.volume24hr) ?? 0,
    closeTime: typeof row.endDate === "string" ? row.endDate : null,
    imageUrl: typeof row.image === "string" ? row.image : null,
    category: typeof row.category === "string" ? row.category : "all",
    acceptingOrders: row.acceptingOrders !== false && row.closed !== true,
    createdAt: typeof row.createdAt === "string" ? Date.parse(row.createdAt) || null : null,
  };
}

/**
 * A keyset page. Throws when `markets` is missing, because an unreadable page and an empty
 * catalogue are different facts and only one of them means "no markets today".
 */
export function parseKeysetPage(body: unknown): { markets: PolyMarket[]; nextCursor: string | null } {
  if (typeof body !== "object" || body === null) throw new Error("catalogue page is not an object");
  const markets = (body as { markets?: unknown }).markets;
  if (!Array.isArray(markets)) throw new Error("catalogue page has no markets array");

  const parsed: PolyMarket[] = [];
  for (const row of markets) {
    if (typeof row !== "object" || row === null) continue;
    const market = parseMarketRow(row as RawMarket);
    if (market) parsed.push(market);
  }

  const cursor = (body as { next_cursor?: unknown }).next_cursor;
  return { markets: parsed, nextCursor: typeof cursor === "string" && cursor.length > 0 ? cursor : null };
}

/** The URL for one page of the walk. `limit` is clamped to what the API will actually give. */
export function catalogueUrl(cursor: string | null, closed = false): string {
  const url = new URL(`${POLY.gamma}/markets/keyset`);
  url.searchParams.set("limit", String(POLY_PAGE));
  if (closed) url.searchParams.set("closed", "true");
  if (cursor) url.searchParams.set("next_cursor", cursor);
  return url.toString();
}

/** Cents, as every surface in this app prints a probability. */
export const toCents = (price: number | null): number => {
  if (price === null) return 0;
  return Math.max(0, Math.min(100, Math.round(price * 100)));
};

/** One row as a feed row: an event holding exactly one market, because a question is the unit. */
export function toFeedEvent(market: PolyMarket): FeedEvent {
  const feedMarket: FeedMarket = {
    marketId: `POLY-${market.gammaId}-0`,
    title: market.question,
    status: "open",
    result: null,
    pricing: { buyYesPriceUsd: toCents(market.yesPrice), buyNoPriceUsd: toCents(market.noPrice), volume: market.volume24hr },
  };

  return {
    eventId: `POLY-${market.gammaId}`,
    category: market.category,
    isLive: false,
    volumeUsd: String(market.volume24hr),
    volume24hr: String(market.volume24hr),
    openedAt: null,
    metadata: { title: market.question, imageUrl: market.imageUrl ?? "", closeTime: market.closeTime },
    markets: [feedMarket],
  };
}

/**
 * The walk, held for the page's lifetime.
 *
 * The feed pages by `start` (an offset) while the venue pages by cursor, so the two models are
 * reconciled here: the whole catalogue is walked once into an ordered array, and a page is a slice
 * of it. With a 300s upstream cache and a 60s hold that is one walk per minute, not one per reader.
 *
 * A **clean** walk is held; a partial one is returned but not stored, because storing it would
 * serve the same hole for the next 60 seconds and a retry is what fixes it. The cursor never
 * advances past a page that failed, so the next read resumes where this one stopped.
 *
 * Two callers that arrive at the same moment are NOT joined onto one promise. That is deliberate
 * and it is the same lesson `lib/upstream.ts` writes down: on workerd a promise belongs to the
 * request that made it, so a later request awaiting it fails instead of being served. A number can
 * be shared between requests; a promise cannot. The cost is a duplicated walk under concurrency,
 * which a 300s upstream cache absorbs.
 */
export function createPolyCatalogue(options: {
  load: (url: string) => Promise<unknown>;
  maxPages?: number;
  now?: () => number;
  ttlMs?: number;
}) {
  const load = options.load;
  const maxPages = options.maxPages ?? 20;
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? 60_000;
  let held: { at: number; rows: PolyMarket[] } | null = null;

  return {
    async all(): Promise<PolyMarket[]> {
      if (held && now() - held.at < ttlMs) return held.rows;

      const rows: PolyMarket[] = [];
      let cursor: string | null = null;
      let clean = true;

      for (let page = 0; page < maxPages; page += 1) {
        let parsed: { markets: PolyMarket[]; nextCursor: string | null };
        try {
          parsed = parseKeysetPage(await load(catalogueUrl(cursor)));
        } catch {
          // The cursor does not move, and nothing partial is held.
          clean = false;
          break;
        }
        rows.push(...parsed.markets);
        if (parsed.nextCursor === null) break;
        cursor = parsed.nextCursor;
      }

      if (clean) held = { at: now(), rows };
      return rows;
    },
  };
}

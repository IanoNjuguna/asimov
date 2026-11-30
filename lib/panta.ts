// Panta: permissionless prediction markets on Solana. Jupiter aggregates Polymarket and will never
// list a market we create here, so this is a different catalogue with a different shape: read the
// catalogue, and to create a market quote the USDC fee, build an unsigned transaction, sign it in
// the wallet, broadcast on our RPC, then register the signature so Panta can verify on chain.
//
// The key is server-side and never reaches the browser. Every function here is called from a route
// handler, never from a component.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = "https://live-api.panta.market/api/v1";

/** Panta answers in base units. USDC has six decimals. */
export const fromBaseUnits = (value: string | number): string => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0.00";
  return (n / 1_000_000).toFixed(2);
};

export type PantaError = { code?: string; message?: string; field?: string };

export class PantaFailure extends Error {
  status: number;
  code?: string;
  field?: string;

  constructor(message: string, status: number, details?: PantaError) {
    super(message);
    this.status = status;
    this.code = details?.code;
    this.field = details?.field;
  }
}

/** A build with no key cannot read or create anything, and that is a state a screen has to name. */
export const isConfigured = (): boolean => Boolean(process.env.PANTA_API_KEY);

function key(): string {
  const value = process.env.PANTA_API_KEY;
  if (!value) throw new PantaFailure("The other catalogue is not connected in this build.", 503);
  return value;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const send = () =>
    fetch(`${BASE}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "X-Api-Key": key(),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });

  let response = await send();

  // Their limiter is per key and tight enough that a burst of page loads trips it. One pause and one
  // retry turns that into a slow read instead of an empty screen. Both the catalogue and a quote are
  // safe to repeat: a quote simply opens a new session, and a register is idempotent per signature.
  if (response.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    response = await send();
  }

  const text = await response.text();
  const parsed = text ? (JSON.parse(text) as unknown) : {};

  if (!response.ok) {
    const details = parsed as PantaError;
    throw new PantaFailure(
      details.message ?? `Panta answered ${response.status}.`,
      response.status,
      details,
    );
  }
  return parsed as T;
}

/* ----------------------------------------------------------------- creating a market */
/* Quote, build, register. The transaction itself is signed by the wallet and broadcast on our    */
/* own RPC, so nothing here ever holds a key that could move a user's money.                     */

export type QuoteInput = {
  wallet: string;
  question: string;
  resolutionRule: string;
  sourcesOfTruth: string[];
  category: string;
  startTime: number;
  endTime: number;
  resolutionTime: number;
  title: string;
  description: string;
  imageUrl: string;
  region?: string;
  marketType?: "standard";
};

export type QuoteResult = {
  createId: string;
  expectedEventPda: string;
  paymentUsdc: string;
  liquidityInjectionUsdc: string;
  platformRevenueUsdc: string;
  marketType: string;
  expiresAt: string;
  blockhashExpiryHintSec: number;
};

export type BuildResult = {
  transaction: string;
  blockhash: string;
  lastValidBlockHeight: number;
  fingerprint: string;
  accounts?: Record<string, string>;
};

export type RegisterResult = {
  event: string;
  status: string;
  imageUrls?: string[];
};

export const quoteMarket = (input: QuoteInput) =>
  call<QuoteResult>("/markets/create/quote/", { ...input, marketType: input.marketType ?? "standard" });

export const buildMarket = (createId: string) =>
  call<BuildResult>("/markets/create/build/", { createId });

export const registerMarket = (createId: string, signature: string) =>
  call<RegisterResult>("/markets/register/", { createId, signature });

/* -------------------------------------------------------------------- the catalogue */

export type CatalogRow = {
  marketId: string;
  category: string;
  title: string;
  description: string;
  images: string[];
  phase: "primary" | "secondary" | "resolved" | "cancelled";
  marketType: string;
  startTime: number;
  endTime: number;
  resolutionTime: number;
  region: string;
  resolved: boolean;
  status: string;
  volumeUsdc: string;
  createdByPartner: boolean;
};

export type CatalogPage = { items: CatalogRow[]; nextCursor: string | null };

// Panta rate-limits, and this screen is the first thing anyone opens. A minute of memory is enough
// to keep double renders, tab switches and the odd refresh from spending the quota they hand out.
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; page: CatalogPage }>();

// Panta's list endpoint answers every row with `title: ""`. The wording only exists on the detail
// endpoint, one market at a time, and each of those answers in about two and a half seconds.
//
// Names used to be warmed strictly behind the response, on the theory that the screen would poll
// until they landed. On Workers that theory fails twice over: workerd cancels anything still
// running when the reply is sent, and the in-memory cache only reaches the one isolate that warmed
// it, so a reader on another isolate waits for a warm that will never help them. Three of four rows
// stayed "Untitled sports market" on the deployed site.
//
// So a page of rows now pays for its own names, with a hard ceiling. The lookups run six at a time
// and the read stops waiting after three seconds whatever is left; a cold page costs about that
// once, and the rows it could not name are picked up by the next page read from the same isolate.
const TITLE_TTL_MS = 10 * 60_000;
const TITLE_BUDGET_MS = 3_000;
const TITLE_CONCURRENCY = 6;
const titles = new Map<string, { at: number; title: string }>();

// A dev server restarts constantly and a deployment restarts on every push, so paying for the same
// twenty lookups each time is waste the reader feels. The file is a cache, never a source of truth,
// and a miss or a corrupt read is silent.
const TITLE_FILE = path.join(process.cwd(), ".cache", "panta-titles.json");
let loadedFromDisk = false;

const loadTitles = async () => {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  try {
    const stored = JSON.parse(await readFile(TITLE_FILE, "utf8")) as Record<
      string,
      { at: number; title: string }
    >;
    for (const [id, entry] of Object.entries(stored)) {
      if (Date.now() - entry.at < TITLE_TTL_MS) titles.set(id, entry);
    }
  } catch {
    // No file yet, or it is not JSON any more. Either way there is nothing to recover.
  }
};

const saveTitles = async () => {
  try {
    const flat: Record<string, { at: number; title: string }> = {};
    for (const [id, entry] of titles) flat[id] = entry;
    await writeFile(TITLE_FILE, JSON.stringify(flat), "utf8");
  } catch {
    // A cache that cannot be written is still a cache in memory.
  }
};

const titleFor = async (marketId: string): Promise<string> => {
  const hit = titles.get(marketId);
  if (hit && Date.now() - hit.at < TITLE_TTL_MS) return hit.title;
  try {
    const detail = await call<{ title?: string }>(`/markets/${marketId}/`);
    const title = detail.title?.trim() ?? "";
    titles.set(marketId, { at: Date.now(), title });
    void saveTitles();
    return title;
  } catch {
    // A missing title is not a reason to hide the row: the screen falls back to the category.
    return hit?.title ?? "";
  }
};

// Fills the cache behind the reader's back. Eight at a time: enough that twenty rows resolve in
// about three rounds, few enough not to look like a scrape to an API that already rate-limits.
const warming = new Set<string>();

const warm = async (ids: string[]): Promise<void> => {
  const queue = ids.filter((id) => !warming.has(id));
  if (!queue.length) return;
  for (const id of queue) warming.add(id);

  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length) {
      const id = queue[cursor++]!;
      await titleFor(id);
      warming.delete(id);
    }
  };
  // Resolves when this batch is finished, so a caller inside a request can wait on it with a budget.
  await Promise.all(
    Array.from({ length: Math.min(TITLE_CONCURRENCY, queue.length) }, worker),
  ).catch(() => undefined);
};

const mergeTitles = (items: CatalogRow[]): CatalogRow[] =>
  items.map((row) => {
    if (row.title) return row;
    const hit = titles.get(row.marketId);
    return hit && Date.now() - hit.at < TITLE_TTL_MS ? { ...row, title: hit.title } : row;
  });

const withKnownTitles = async (items: CatalogRow[]): Promise<CatalogRow[]> => {
  await loadTitles();
  let named = mergeTitles(items);

  const unnamed = named.filter((row) => !row.title).map((row) => row.marketId);
  if (!unnamed.length) return named;

  // Awaited, but not indefinitely: the page waits for whatever the detail reads can deliver inside
  // the budget and leaves the rest to a later read from this isolate. A lookup that outlives the
  // response on its own is cancelled by the runtime, which is what `after` is for.
  await Promise.race([
    warm(unnamed),
    new Promise<void>((resolve) => setTimeout(resolve, TITLE_BUDGET_MS)),
  ]);
  named = mergeTitles(named);

  const left = named.filter((row) => !row.title).map((row) => row.marketId);
  if (left.length) {
    try {
      const { after } = await import("next/server");
      after(() => warm(left));
    } catch {
      // No request scope (tests, scripts): the rows that are still unnamed stay that way.
    }
  }
  return named;
};

export const listMarkets = async (options: {
  cursor?: string;
  category?: string;
  status?: "primary" | "secondary" | "resolved" | "cancelled";
  createdBy?: "me";
  limit?: number;
}): Promise<CatalogPage> => {
  const query = new URLSearchParams();
  if (options.cursor) query.set("cursor", options.cursor);
  if (options.category) query.set("category", options.category);
  if (options.status) query.set("status", options.status);
  if (options.createdBy) query.set("createdBy", options.createdBy);
  query.set("limit", String(options.limit ?? 20));

  const key = query.toString();
  const hit = cache.get(key);

  // A cached page still goes through the title merge on the way out: the raw page is what is stored,
  // the names are merged on every read, so a lookup that landed a second ago shows up on the next
  // poll without spending another list request.
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ...hit.page, items: await withKnownTitles(hit.page.items) };
  }

  const page = await call<CatalogPage>(`/markets/?${key}`);
  cache.set(key, { at: Date.now(), page });
  return { ...page, items: await withKnownTitles(page.items) };
};

/**
 * One market from the other catalogue, for its own screen.
 *
 * The list answers every row with `title: ""`, so a row is only ever half a market: the detail read
 * is where the wording, the description and the resolution rule live. Fields are read defensively
 * because this is a partner's payload and only `title` has ever been relied on; anything absent is
 * absent on the screen rather than rendered as `undefined`.
 */
export type MarketDetail = {
  marketId: string;
  title: string;
  description: string;
  imageUrl: string | null;
  category: string;
  endTime: number | null;
  resolutionRule: string | null;
  sourcesOfTruth: string[];
};

const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export const getMarketDetail = async (marketId: string): Promise<MarketDetail> => {
  const raw = await call<Record<string, unknown>>(`/markets/${marketId}/`);
  const sources = Array.isArray(raw.sourcesOfTruth)
    ? raw.sourcesOfTruth.filter((s): s is string => typeof s === "string" && s.trim() !== "")
    : [];

  return {
    marketId,
    title: str(raw.title),
    description: str(raw.description),
    imageUrl: str(raw.imageUrl ?? raw.image ?? raw.images) || null,
    category: str(raw.category),
    endTime: num(raw.endTime),
    resolutionRule: str(raw.resolutionRule) || null,
    sourcesOfTruth: sources,
  };
};

export { CATEGORIES, type Category } from "./markets";

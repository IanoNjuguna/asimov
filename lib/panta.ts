// Panta: permissionless prediction markets on Solana. Jupiter aggregates Polymarket and will never
// list a market we create here, so this is a different catalogue with a different shape: read the
// catalogue, and to create a market quote the USDC fee, build an unsigned transaction, sign it in
// the wallet, broadcast on our RPC, then register the signature so Panta can verify on chain.
//
// The key is server-side and never reaches the browser. Every function here is called from a route
// handler, never from a component.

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
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.page;

  const page = await call<CatalogPage>(`/markets/?${key}`);
  cache.set(key, { at: Date.now(), page });
  return page;
};

export { CATEGORIES, type Category } from "./markets";

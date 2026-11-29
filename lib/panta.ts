// Panta: permissionless prediction markets on Solana. Jupiter aggregates Polymarket and
// will never list a market we create here, so this is a different catalogue with a
// different shape: quote the USDC fee, build an unsigned transaction, sign it in the
// wallet, broadcast on our RPC, then register the signature so Panta can verify on chain.
//
// The key is server-side and never reaches the browser. Every function here is called
// from a route handler, never from a component.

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

function key(): string {
  const value = process.env.PANTA_API_KEY;
  if (!value) throw new PantaFailure("Set PANTA_API_KEY on the server.", 503);
  return value;
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "X-Api-Key": key(),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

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

export { CATEGORIES, type Category } from "./markets";

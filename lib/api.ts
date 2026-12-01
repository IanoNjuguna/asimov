import { NextResponse } from "next/server";

/** Base58 of a 32-byte key: 32 to 44 characters, no 0/O/I/l. */
const PUBKEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const isPubkey = (value: unknown): value is string =>
  typeof value === "string" && PUBKEY.test(value);

export const MIN_STAKE_USD = 5;
export const MAX_STAKE_USD = 250;

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * What the venue said, unwrapped from the JSON envelope it wraps it in.
 *
 * Jupiter answers a refusal with a body like
 * `{"type":"invalid_request_error","message":"Insufficient funds","code":"INSUFFICIENT_FUNDS"}`
 * and `lib/jup` carries it in the thrown message, so a route that passed the message through
 * put a JSON blob on the reader's screen. The code is the part worth acting on.
 */
function venue(e: unknown) {
  const raw = e instanceof Error ? e.message : "";
  const at = raw.indexOf("{");
  if (at < 0) return { raw, code: undefined, said: undefined };

  try {
    const parsed = JSON.parse(raw.slice(at)) as { code?: string; message?: string };
    return { raw, code: parsed.code, said: parsed.message };
  } catch {
    return { raw, code: undefined, said: undefined };
  }
}

/** The venue's own refusal code, for a route that wants to branch before it answers. */
export function venueCode(e: unknown): string | undefined {
  return venue(e).code;
}

/** A refusal the reader can act on, keyed by the venue's own code. */
const ACT_ON: Record<string, { text: string; status: number }> = {
  INSUFFICIENT_FUNDS: {
    text: "This wallet does not hold enough USDC for that order. Add funds and try again.",
    status: 409,
  },
  // Jupiter simulates the order against the wallet's real balances before it builds anything, so
  // this code is what an unbacked stake looks like from the outside: the venue will not say whether
  // it was the money or the market, only that the simulation failed. Every probe that reached it
  // was a wallet that could not cover the stake, which is also the case a reader can act on.
  simulation_failed_unknown: {
    text: "This order would not go through for this wallet. It usually means the wallet cannot cover the stake and fees: add USDC and try again.",
    status: 409,
  },
  // A settled market has no book left to fill against, which the venue reports as thin liquidity.
  // The order route asks the market for its status before answering, so this text is the fallback
  // when that read fails.
  no_shares_available: {
    text: "There is nothing on the book for that side of this market right now.",
    status: 409,
  },
  invalid_transaction: { text: "The order did not submit. Try again.", status: 502 },
  order_history_not_found: { text: "No fills for this order yet.", status: 404 },
};

/**
 * Upstream failures carry their own text; pass it through, capped, without the envelope.
 *
 * The hint depends on WHICH upstream refused, not on the status code. A 403 from the Solana RPC
 * used to be answered with Jupiter's key advice, which sends the reader to the wrong service:
 * a keyless RPC refuses the enhanced methods and that is what a missing ALCHEMY_API_KEY looks like.
 */
export function upstream(e: unknown) {
  const { raw, code, said } = venue(e);

  const known = code ? ACT_ON[code] : undefined;
  if (known) return fail(known.text, known.status);

  const status = /->\s*(401|403)/.test(raw) ? 403 : 502;

  let hint = "";
  if (status === 403) {
    if (/^jupiter\s/i.test(raw)) {
      hint = " Trading needs a Jupiter API key: set JUP_API_KEY on the server, from portal.jup.ag.";
    } else if (/^rpc\s/i.test(raw)) {
      hint = " The RPC refused this read. Set ALCHEMY_API_KEY so chain reads go through Alchemy.";
    }
  }

  const headline = raw.includes("{") ? raw.slice(0, raw.indexOf("{")).trim() : raw;
  const message = said ? `${headline} (${said})` : headline;

  return fail((message || "Upstream request failed.").slice(0, 240) + hint, status);
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

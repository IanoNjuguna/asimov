/**
 * A token bucket, kept pure so it can be tested without a server.
 *
 * The app has no accounts and no sessions: the wallet signature is the only credential, so
 * there is nothing to authenticate. What it does need is a ceiling on how many upstream
 * Jupiter calls one client can set off, because the upstream is the scarce thing. Keyless,
 * it allows 0.5 req/s for the whole app, and `lib/jup.ts` already serialises every call
 * through one queue. A single loop at `/api/quote` therefore does not just slow that client
 * down, it starves every other tab, including the one on the judge's phone.
 *
 * Token buckets rather than a fixed window: a window lets a client spend its whole allowance
 * twice in a row across the boundary, so a burst of 20 becomes a burst of 40.
 *
 * This lives in one process. One node or one isolate means one bucket per client, which is
 * the intended shape here. A multi-instance deploy would need the count in a shared store,
 * and that is a different PR with a dependency attached.
 */

export type Bucket = { tokens: number; at: number };

/** How much of the allowance one action costs, in requests. */
export type Verdict = { ok: true } | { ok: false; retryAfter: number };

export function take(
  buckets: Map<string, Bucket>,
  key: string,
  perMinute: number,
  burst: number,
  now: number = Date.now(),
): Verdict {
  const refillPerMs = perMinute / 60_000;
  const current = buckets.get(key);

  // A first request arrives with a full bucket: the allowance is a ceiling on sustained
  // traffic, not a penalty for being new.
  const bucket: Bucket = current ?? { tokens: burst, at: now };

  const elapsed = Math.max(0, now - bucket.at);
  const tokens = Math.min(burst, bucket.tokens + elapsed * refillPerMs);

  if (tokens < 1) {
    buckets.set(key, { tokens, at: now });
    // Seconds until one token exists, rounded up, and never zero: a Retry-After of 0 invites
    // the client to retry immediately and compounds the burst.
    const retryAfter = Math.max(1, Math.ceil((1 - tokens) / refillPerMs / 1000));
    return { ok: false, retryAfter };
  }

  buckets.set(key, { tokens: tokens - 1, at: now });
  return { ok: true };
}

/**
 * The map is keyed by client address and lives as long as the process. Without a ceiling it
 * is a memory leak with a friendly name, so a flood of distinct addresses resets it: the
 * cost of dropping the counts is one free burst each, and the cost of not dropping them is
 * an unbounded map.
 */
export function bound(buckets: Map<string, Bucket>, limit = 5_000): void {
  if (buckets.size > limit) buckets.clear();
}

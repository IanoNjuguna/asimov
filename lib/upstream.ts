/**
 * The three things every call to the venue shares: one queue that keeps the app under the
 * upstream's rate limit, one small memo in front of it, and one deadline on each socket.
 *
 * They are built here with their numbers passed in rather than hard-coded, so a test can run
 * them at a zero gap and a four-entry ceiling instead of sleeping through the real ones.
 * `lib/jup.ts` is the only caller, and it owns the constants.
 */

export type Scheduler = {
  /** Claim the next start slot, wait for it, then run one call. */
  run: <T>(task: () => Promise<T>) => Promise<T>;
};

/**
 * A minimum gap between call starts, kept as a reservation rather than a queue.
 *
 * Nothing here hands a promise from one request to another, and that is the point. On workerd a
 * promise belongs to the request that created it: when that request ends its I/O is gone, and a
 * later request that awaits the same promise fails instead of being served. A number can be shared
 * across requests; a promise cannot. So the shared state is the last claimed start, the reservation
 * is taken synchronously before any await, and the wait is each caller's own sleep.
 *
 * What was given up against the queue: a trade no longer jumps ahead of a read that claimed first.
 * What was bought: no call can hang on, or fail because of, another request's promise, which is
 * what took the feed down when two loads overlapped.
 */
export function createScheduler({ gapMs, now = Date.now }: { gapMs: number; now?: () => number }): Scheduler {
  let lastAt = 0;

  return {
    async run<T>(task: () => Promise<T>): Promise<T> {
      // Reserved before the first await: that is what makes two concurrent callers take two slots.
      const claimed = Math.max(now(), lastAt + gapMs);
      lastAt = claimed;

      const wait = claimed - now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      return task();
    },
  };
}

type Entry = { at: number; value: unknown };

export type Memo = {
  /** The stored value if it is younger than `ttlMs`. A ttl of zero never hits. */
  read: <T>(key: string, ttlMs: number) => T | undefined;
  /** Store one value. A ttl of zero stores nothing, because the caller wants every read fresh. */
  write: (key: string, ttlMs: number, value: unknown) => void;
  /**
   * The stored answer if it is fresh, otherwise a call.
   *
   * Deliberately NOT "or the one already on its way": handing a caller another request's in-flight
   * promise is what broke overlapping loads on the Worker, because that promise dies with the
   * request that made it. Two readers on one cold key now make two calls, spaced by the scheduler.
   */
  load: <T>(key: string, ttlMs: number, run: () => Promise<T>) => Promise<T>;
  readonly size: number;
};

/**
 * A TTL cache with a ceiling.
 *
 * Keys carry ids that come from the venue and from wallets, so the set of keys never stops
 * growing; without the ceiling this map is a slow leak that only shows up in long uptime.
 * Expired entries go first, then the least recently written, which is what a feed of lists
 * wants: the newest pages are the ones still being asked for.
 */
export function createMemo({
  limit,
  maxAgeMs,
  now = Date.now,
}: {
  limit: number;
  maxAgeMs: number;
  now?: () => number;
}): Memo {
  const entries = new Map<string, Entry>();

  function prune(at: number): void {
    if (entries.size < limit) return;
    for (const [key, entry] of entries) {
      if (at - entry.at >= maxAgeMs) entries.delete(key);
    }
    // Insertion order is write order, so this drops the oldest writes first.
    for (const key of entries.keys()) {
      if (entries.size <= limit / 2) break;
      entries.delete(key);
    }
  }

  /** The entry this key can still be served from, if there is one. Expired ones leave on sight. */
  function lookup(key: string, ttlMs: number): Entry | undefined {
    if (ttlMs <= 0) return undefined;
    const hit = entries.get(key);
    if (!hit) return undefined;
    if (now() - hit.at < ttlMs) return hit;
    entries.delete(key);
    return undefined;
  }

  function store(key: string, ttlMs: number, value: unknown): void {
    if (ttlMs <= 0) return;
    prune(now());
    entries.set(key, { at: now(), value });
  }

  return {
    read<T>(key: string, ttlMs: number): T | undefined {
      return lookup(key, ttlMs)?.value as T | undefined;
    },
    write(key: string, ttlMs: number, value: unknown): void {
      store(key, ttlMs, value);
    },
    async load<T>(key: string, ttlMs: number, run: () => Promise<T>): Promise<T> {
      // A caller that wants every read fresh is not asking to share a stored answer.
      if (ttlMs <= 0) return run();

      const hit = lookup(key, ttlMs);
      if (hit) return hit.value as T;

      const value = await run();
      store(key, ttlMs, value);
      return value;
    },
    get size(): number {
      return entries.size;
    },
  };
}

/**
 * Run one socket with a deadline.
 *
 * The queue is serial, so a call that never answers holds every call behind it. The abort turns
 * that into a failed request, and the message names the call, because the reader of the log
 * cannot tell which one hung. The race is there for the socket that ignores the signal: the
 * deadline holds whether or not the callee co-operates.
 */
export async function withDeadline<T>(
  ms: number,
  run: (signal: AbortSignal) => Promise<T>,
  label: string,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const hung = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      "abort",
      () => reject(new Error(`${label} -> no answer in ${ms} ms`)),
      { once: true },
    );
  });

  const call = run(controller.signal);
  // Settled after the race is decided it would surface as an unhandled rejection instead.
  call.catch(() => undefined);

  try {
    return await Promise.race([call, hung]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The three things every call to the venue shares: one queue that keeps the app under the
 * upstream's rate limit, one small memo in front of it, and one deadline on each socket.
 *
 * They are built here with their numbers passed in rather than hard-coded, so a test can run
 * them at a zero gap and a four-entry ceiling instead of sleeping through the real ones.
 * `lib/jup.ts` is the only caller, and it owns the constants.
 */

/** Reads may wait; a trade may not. The queue reorders on this, and never on the gap itself. */
export type Priority = "read" | "write";

type Pending = {
  priority: Priority;
  run: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
};

export type Scheduler = {
  /** Queue one call. Resolves or rejects with the call itself, never with the queue's state. */
  run: <T>(priority: Priority, task: () => Promise<T>) => Promise<T>;
};

/**
 * One call at a time, with a minimum gap between call starts, and a write jumps the reads.
 *
 * One lane rather than two: the gap is what the venue charges for, so it has to be global, but
 * the ORDER is free. A trade therefore waits behind the read that is already in flight and
 * behind its own predecessors, and never behind a backlog of feed pages.
 */
export function createScheduler({ gapMs, now = Date.now }: { gapMs: number; now?: () => number }): Scheduler {
  const pending: Pending[] = [];
  let running = false;
  let lastAt = 0;

  async function drain(): Promise<void> {
    if (running) return;
    running = true;
    try {
      while (pending.length > 0) {
        const task = pending.shift() as Pending;
        // Measured from the previous call's start, which is how 0.5 req/s is spent.
        const wait = Math.max(0, lastAt + gapMs - now());
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        lastAt = now();
        try {
          task.resolve(await task.run());
        } catch (error) {
          // A failed call fails its own caller only: anything queued still gets to run.
          task.reject(error);
        }
      }
    } finally {
      running = false;
    }
  }

  function run<T>(priority: Priority, task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const entry: Pending = {
        priority,
        run: task as () => Promise<unknown>,
        resolve: resolve as (value: unknown) => void,
        reject,
      };
      // Writes queue ahead of every read that has not started, and behind each other.
      const firstRead = pending.findIndex((item) => item.priority === "read");
      if (priority === "write" && firstRead !== -1) pending.splice(firstRead, 0, entry);
      else pending.push(entry);
      void drain();
    });
  }

  return { run };
}

type Entry = { at: number; value: unknown };

export type Memo = {
  /** The stored value if it is younger than `ttlMs`. A ttl of zero never hits. */
  read: <T>(key: string, ttlMs: number) => T | undefined;
  /** Store one value. A ttl of zero stores nothing, because the caller wants every read fresh. */
  write: (key: string, ttlMs: number, value: unknown) => void;
  /**
   * The stored answer, or the one already on its way, or a fresh call.
   *
   * This is the entry point every read wants. Asking the memo only after a call resolves is what
   * makes two callers pay for one answer: the key is empty while the first request is in flight,
   * so the second queues a duplicate and waits the full gap for it.
   */
  load: <T>(key: string, ttlMs: number, run: () => Promise<T>) => Promise<T>;
  readonly size: number;
};

/**
 * A TTL cache with a ceiling, and one request per key at a time.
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
  // Answers that have been asked for and not yet arrived. Bounded by concurrency, not by keys:
  // an entry leaves as soon as its call settles, either way.
  const inflight = new Map<string, Promise<unknown>>();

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
      // A caller that wants every read fresh is not asking to be joined to someone else's read.
      if (ttlMs <= 0) return run();

      const hit = lookup(key, ttlMs);
      if (hit) return hit.value as T;

      const pending = inflight.get(key);
      if (pending) return pending as Promise<T>;

      const call = run();
      inflight.set(key, call);
      try {
        const value = await call;
        store(key, ttlMs, value);
        return value;
      } finally {
        // Deleted on failure too, so the next ask is a new attempt rather than the same
        // rejection for as long as the process lives.
        inflight.delete(key);
      }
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

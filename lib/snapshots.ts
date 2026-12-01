// Server only: the 24h reference the screens print beside a price.
//
// Nothing upstream carries a previous price. The feed payload has today's number and no history,
// and asking the venue for one series per market would spend the whole request budget on a detail.
// So the app records its own: a snapshot of every market on the screen, at most once every five
// minutes, and later the row nearest to 24 hours ago. A delta is then the current price minus that,
// in cents.
//
// Three rules keep the number honest, and each of them is a test in lib/snapshots.test.ts:
//   A reference outside the band is not used. A writer that stopped overnight prints nothing,
//   rather than a comparison against yesterday's yesterday.
//   A movement under a cent prints nothing. "+0" is noise in a list.
//   Nothing here throws. The feed has to render whether or not there is a database.

const CHUNK = 120;

export type Snapshot = { marketId: string; priceMicro: number };

// The arithmetic lives in lib/delta.ts, because the market screen runs the same subtraction in the
// browser and must not pull a module that reads the database into the client bundle.
export { deltaCents, showsDelta, MIN_MOVE_CENTS } from "@/lib/delta";

/**
 * The reference prices, by market, or an empty map. Never throws: the three outcomes a caller can
 * see are "here is the answer", "there is no database", and "the database did not answer", and the
 * screen prints the same thing for the last two, which is nothing.
 */
export async function getRefs24h(marketIds: string[]): Promise<Map<string, number>> {
  const refs = new Map<string, number>();
  const base = baseUrl();
  if (!base || marketIds.length === 0) return refs;

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
  for (let i = 0; i < marketIds.length; i += CHUNK) {
    const ids = marketIds.slice(i, i + CHUNK);
    const query = `${base}/rest/v1/price_24h?select=market_id,price_micro&market_id=in.(${ids
      .map(encodeURIComponent)
      .join(",")})`;
    try {
      const res = await fetch(query, { headers: authHeaders(key), cache: "no-store" });
      if (!res.ok) continue;
      for (const [id, price] of parseRefs(await res.json())) refs.set(id, price);
    } catch {
      // One chunk failing must not empty the map for the chunks that worked.
      continue;
    }
  }
  return refs;
}

/** PostgREST rows to a map. A row that cannot be trusted is dropped, never read as zero. */
export function parseRefs(input: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(input)) return out;
  for (const raw of input) {
    if (typeof raw !== "object" || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const id = record.market_id;
    if (typeof id !== "string" || !id) continue;
    const price = Number(record.price_micro);
    if (!Number.isFinite(price) || price < 0) continue;
    out.set(id, price);
  }
  return out;
}

let lastWrite = 0;

/**
 * Record a snapshot of these markets, at most once every five minutes per process.
 *
 * Called from the feed's own render rather than from a cron: the page already holds the prices, so
 * this costs one insert on a visit that arrives after a five minute gap, and nothing at all on the
 * next fifty. A demo gets its history from being used, which is the only traffic a three day build
 * reliably has. Awaited rather than fired and forgotten, because a Worker is allowed to stop the
 * moment a response is returned.
 */
export async function maybeSnapshot(snapshots: Snapshot[]): Promise<void> {
  const now = Date.now();
  if (now - lastWrite < 5 * 60_000) return;
  // Set before the await: two renders in the same tick must not both decide they are the one.
  lastWrite = now;

  const base = baseUrl();
  if (!base || snapshots.length === 0) return;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

  const rows = snapshots
    .filter((s) => Number.isFinite(s.priceMicro) && s.priceMicro >= 0)
    .map((s) => ({ market_id: s.marketId, price_micro: Math.round(s.priceMicro) }));
  if (rows.length === 0) return;

  try {
    await fetch(`${base}/rest/v1/price_snapshots?on_conflict=market_id,taken_at`, {
      method: "POST",
      headers: {
        ...authHeaders(key),
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
      cache: "no-store",
    });
  } catch {
    // A snapshot that did not land is a delta that will not print. Nothing to tell the reader.
  }
}

/** The markets on the screen, in the shape the store wants. */
export function snapshotsFrom(events: { markets: { marketId: string; pricing: { buyYesPriceUsd: number } }[] }[]): Snapshot[] {
  const seen = new Set<string>();
  const out: Snapshot[] = [];
  for (const event of events) {
    for (const market of event.markets) {
      if (seen.has(market.marketId)) continue;
      seen.add(market.marketId);
      out.push({ marketId: market.marketId, priceMicro: market.pricing.buyYesPriceUsd });
    }
  }
  return out;
}

function baseUrl(): string | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return url.replace(/\/+$/, "");
}

function authHeaders(key: string) {
  // Same two headers the leaderboard sends: PostgREST wants the key twice, once for the gateway
  // and once as the bearer.
  return { apikey: key, Authorization: `Bearer ${key}` } as Record<string, string>;
}

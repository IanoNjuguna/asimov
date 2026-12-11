/**
 * Route ids are ours, and the venue's are not (#309).
 *
 * Today's URLs look like `/m/POLY-6053357-1`, where the number came out of Jupiter's payload and
 * the trailing segment picked the outcome. Every one of those links, bookmarks and shared cards
 * has to keep working after the venue changes, so the mapping lives in exactly one place and
 * fails to `null` rather than to a half-resolved market.
 *
 * The resolver reads the catalogue rather than the CLOB: one request answers the condition id and
 * both token ids together, and the catalogue is the thing every other read already has cached.
 */

export type RouteId = {
  /** The venue's numeric market id, as a string. */
  gammaId: string;
  /** Which outcome the trailing segment named: 0 is Yes, 1 is No. */
  outcomeIndex: 0 | 1;
};

/**
 * `POLY-6053357-1` → `{ gammaId: "6053357", outcomeIndex: 1 }`.
 *
 * Anything else is `null`: a bare number, a slug, a negative index, an index above one. A route
 * id is a promise about a URL, so a malformed one must not resolve to some other market.
 */
export function parseRouteId(routeId: string): RouteId | null {
  const match = /^POLY-(\d+)-([01])$/.exec(routeId.trim());
  if (!match) return null;
  return { gammaId: match[1], outcomeIndex: match[2] === "1" ? 1 : 0 };
}

export type ResolvedMarket = {
  gammaId: string;
  conditionId: string;
  /** Index 0 is Yes, index 1 is No, matching `outcomeIndex`. */
  tokenIds: [string, string];
};

/**
 * The token ids out of a catalogue row.
 *
 * `clobTokenIds` arrives as a JSON **string** in this API, not as an array, which is the kind of
 * shape that silently yields `undefined` on the second element and a market nobody can trade. So
 * it is parsed, and a row that does not carry exactly two ids is a throw: `ids.test.ts` pins it.
 */
export function tokenIdsFrom(row: { clobTokenIds?: unknown }): [string, string] {
  const raw = row.clobTokenIds;
  let ids: unknown = raw;

  if (typeof raw === "string") {
    try {
      ids = JSON.parse(raw);
    } catch {
      throw new Error("clobTokenIds is a string that is not JSON");
    }
  }

  if (!Array.isArray(ids) || ids.length !== 2) {
    throw new Error(`clobTokenIds must be two ids, got ${JSON.stringify(raw)?.slice(0, 80)}`);
  }
  const [yes, no] = ids;
  if (typeof yes !== "string" || typeof no !== "string" || yes.length === 0 || no.length === 0) {
    throw new Error("clobTokenIds must be two non-empty strings");
  }
  return [yes, no];
}

/** The condition id, refused when absent: an order cannot be addressed without it. */
export function conditionIdFrom(row: { conditionId?: unknown }): string {
  const id = row.conditionId;
  if (typeof id !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(id)) {
    throw new Error("conditionId must be a 32-byte hex string");
  }
  return id;
}

/**
 * The whole identity of one market, from one catalogue row, or `null` when the row cannot be
 * resolved. `null` is the answer an unknown route id gets; a throw here would 500 a page whose
 * only problem is a stale link.
 */
export function identityFrom(row: { id?: unknown; conditionId?: unknown; clobTokenIds?: unknown }): ResolvedMarket | null {
  const gammaId = typeof row.id === "string" ? row.id : null;
  if (!gammaId) return null;
  try {
    return { gammaId, conditionId: conditionIdFrom(row), tokenIds: tokenIdsFrom(row) };
  } catch {
    return null;
  }
}

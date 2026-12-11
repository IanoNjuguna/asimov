/**
 * Polymarket's hosts, its chain and our fee, in one place (#309).
 *
 * Nothing else in `lib/poly/` may hardcode a URL. Two reasons this is not ceremony: the venue
 * runs three different hosts (catalogue, order book, history) and they are not interchangeable;
 * and the fee is a commercial number that a reviewer should be able to find without grepping.
 *
 * Measured 2026-12-11:
 *   - the catalogue is `gamma-api.polymarket.com`, paged by KEYSET (100 rows max, `offset` past a
 *     shallow depth answers 422), and every response is `cache-control: max-age=300`
 *   - the order book is `clob.polymarket.com`, and `/book?token_id=` answers 200 with no key
 *   - prices history moved to `data-api.polymarket.com` (#306)
 */

export const POLY = {
  /** Polygon mainnet. Every id in this directory is an EIP-155 id. */
  chainId: 137,
  gamma: "https://gamma-api.polymarket.com",
  clob: "https://clob.polymarket.com",
  data: "https://data-api.polymarket.com",
  /**
   * Our builder fee, in basis points, on a TAKER fill only.
   *
   * 50 is the number the owner picked on 11 Dec 2026: half of one percent, under the venue's
   * 100 bps ceiling, and small enough that it does not justify leaving the app for
   * polymarket.com. Makers pay nothing, which is also the venue's own rule.
   */
  builderFeeBps: 50,
  /** The venue refuses a rate above this, so a typo here must not reach an order. */
  builderFeeCeilingBps: 100,
} as const;

/** What one catalogue page will return, whatever we ask for. */
export const POLY_PAGE = 100;

/**
 * Which venue this deployment reads.
 *
 * `jup` is the default because it is the one that trades today: a deploy that sets nothing must
 * not be the deploy that ships a half-finished switch. `VENUE=poly` is the opt-in, which is why
 * every poly read below is reachable without either venue's credentials.
 */
export const VENUE: "jup" | "poly" = process.env.VENUE === "poly" ? "poly" : "jup";

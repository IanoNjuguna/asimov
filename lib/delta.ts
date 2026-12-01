/**
 * The 24h move, as a number.
 *
 * Split out from the store in `lib/snapshots.ts` for one reason: the market screen computes this
 * in the browser, against a reference the server handed it, every time the quote polls. That
 * module opens a database connection; this one is arithmetic and can be shipped to a phone.
 *
 * A cent is ten thousand micro dollars, because a price of 1.00 is 1_000_000 micro.
 */
const CENT_MICRO = 10_000;

/** The floor for printing anything at all. Under it the screen says nothing. */
export const MIN_MOVE_CENTS = 1;

export function deltaCents(nowMicro: number, refMicro: number): number {
  return Math.round((nowMicro - refMicro) / CENT_MICRO);
}

export function showsDelta(delta: number): boolean {
  return Math.abs(delta) >= MIN_MOVE_CENTS;
}

/** Jupiter quotes prices in micro USD: 620000 = $0.62. */
export const micro = (n: number | string | null | undefined): number =>
  Number(n ?? 0) / 1e6;

/** 0.62 -> "62" */
/** Under one percent keeps a decimal: the difference between 0.1 and 1 is the whole point. */
export const pct = (priceMicro: number): string => {
  const p = (priceMicro / 1e6) * 100;
  const s = p > 0 && p < 1 ? p.toFixed(1) : p.toFixed(0);
  return s.replace(/\.0$/, "");
};

/** 0.047 -> "4.7¢", 0.06 -> "6¢" */
export const cents = (priceMicro: number): string => {
  const c = priceMicro / 1e6 * 100;
  const s = c < 10 ? c.toFixed(1) : c.toFixed(0);
  return `${s.replace(/\.0$/, "")}¢`;
};

/**
 * What a dollar becomes if the side is right: 36¢ -> "2.8x".
 *
 * The price says what you pay. This says what you get, and a reader who has never bought a
 * contract before understands "2.8x" without being taught what a cent of probability means.
 * One decimal under 10x and none above it, so a 3¢ long shot reads "33x" rather than "33.3x".
 * Never below 1x, because a contract cannot return less than it cost.
 */
export const multiple = (priceMicro: number): string => {
  const price = priceMicro / 1e6;
  if (price <= 0.001) return "—";
  const x = 1 / price;
  return `${Math.max(1, x).toFixed(x >= 10 ? 0 : 1)}x`;
};

export const usd = (n: number): string => {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return `$${n.toFixed(0)}`;
};

/**
 * A figure that is already in micro-USD, read as dollars and cents.
 *
 * The portfolio total is two micro values added together: the cash read from the chain and the
 * venue's marked value. Dividing one of them and not the other printed `$1081800.32` for 32 cents
 * plus a $1.08 position, which is why this is a named function with a test rather than an
 * expression inside a component.
 */
export const usdMicro = (microSum: number): string => `$${(microSum / 1e6).toFixed(2)}`;

/**
 * A wallet's USDC, which the chain reports in base units (six decimals), to the cent with
 * thousands separated: `1234567` is `1.23`, `1234567890` is `1,234.57`.
 *
 * Grouped by hand rather than through `toLocaleString`, because the same number can render
 * on the server and in the browser and must come out identical in both.
 */
export const usdcAmount = (baseUnits: string | number): string => {
  const n = Number(baseUnits) / 1e6;
  if (!Number.isFinite(n)) return "0.00";
  const [whole, fraction] = Math.abs(n).toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n < 0 ? "-" : ""}${grouped}.${fraction}`;
};

/** SOL pays the fees and is usually a few hundredths: four places, trailing zeros trimmed. */
export const solAmount = (sol: number): string => {
  if (!Number.isFinite(sol) || sol <= 0) return "0";
  if (sol < 0.0001) return "<0.0001";
  return sol.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
};

export const contractsFor = (stakeUsd: number, priceMicro: number): number =>
  priceMicro > 0 ? stakeUsd / (priceMicro / 1e6) : 0;

/** Payout at settlement for a stake: contracts * $1, i.e. stake / price. */
export const payoutFor = (stakeUsd: number, priceMicro: number): number =>
  contractsFor(stakeUsd, priceMicro);

export const profitFor = (stakeUsd: number, priceMicro: number): number =>
  payoutFor(stakeUsd, priceMicro) - stakeUsd;

/** Time to close, as a short label. `now` is passed in so the value is computed at request time and
 *  never baked into a prerender: Next's cacheComponents rejects a bare Date.now() during prerender. */
export function closesIn(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "";
  const ms = new Date(iso).getTime() - now;
  if (Number.isNaN(ms)) return "";
  if (ms <= 0) return "closed";
  const h = ms / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))}m`;
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

/** "closes in 2h", or just "closed": the bare value cannot be prefixed. */
export const closesLabel = (iso: string | null | undefined, now?: number): string => {
  const value = closesIn(iso, now);
  if (!value) return "";
  return value === "closed" ? "closed" : `closes ${value}`;
};

/** How long ago a unix second was, as a short label. `now` is passed in for the same reason
 *  `closesIn` takes one, so a receipt never depends on when the component was rendered. */
export function ago(unixSeconds: number, now: number = Date.now()): string {
  const ms = now - unixSeconds * 1000;
  if (!Number.isFinite(ms) || ms < 0) return "now";
  const minutes = ms / 60_000;
  if (minutes < 1) return "now";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

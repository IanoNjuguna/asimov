/**
 * Shared between the browser and the server, so it holds no keys and no fetch.
 * Panta's own error message is the only place this list is written down: "category must be
 * one of: crypto, entertainment, finance, other, politics, science, sports, world".
 */
export const CATEGORIES = [
  "crypto",
  "entertainment",
  "finance",
  "other",
  "politics",
  "science",
  "sports",
  "world",
] as const;

export type Category = (typeof CATEGORIES)[number];

/** Panta answers in base units. USDC has six decimals. */
export const formatUsdc = (baseUnits: string | number): string => {
  const n = Number(baseUnits);
  if (!Number.isFinite(n)) return "0.00";
  return (n / 1_000_000).toFixed(2);
};

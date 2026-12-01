"use client";

import { pct } from "@/lib/format";
import type { MarketOption } from "@/lib/options";

/**
 * Two outcomes, head to head. The shape Kalshi puts at the top of a two-sided market and the one
 * thing our market screen was missing: a bar that says which way the room leans before you read a
 * single number.
 *
 * Tug of war, not decoration: name and percentage on each side, the split in the middle, and each
 * half is the tap target for that outcome. With two outcomes the strip of chips underneath was the
 * same list a second time, so this replaces it rather than sitting above it.
 *
 * The bar is printed in two tones, not two hues. The chart below gives each series an ink, but its
 * order is the venue's, and a bar whose left half is orange while the chart's orange belongs to the
 * other outcome is worse than a bar with no colour at all. Position carries the split; the numbers
 * carry the meaning.
 */
export function DuelBar({
  options,
  currentId,
  onSelect,
}: {
  options: MarketOption[];
  currentId: string;
  onSelect: (marketId: string) => void;
}) {
  const [left, right] = options;
  // Two dead prices are a resolved market, not a 50/50. The caller hides the bar in that case; this
  // guards the share anyway, because a bar drawn from two zeros is a claim about nothing.
  const leftShare = share(left.yes, right.yes);

  return (
    <section className="mt-4 px-4" aria-label={`${left.title} against ${right.title}`}>
      <Side option={left} current={left.marketId === currentId} onSelect={onSelect} align="left" />
      <div className="mt-1.5 flex h-[6px] gap-[2px]">
        <span className="h-full bg-ink" style={{ width: `${leftShare}%` }} aria-hidden />
        <span className="h-full flex-1 bg-line" aria-hidden />
      </div>
      <Side option={right} current={right.marketId === currentId} onSelect={onSelect} align="right" />
    </section>
  );
}

function Side({
  option,
  current,
  onSelect,
  align,
}: {
  option: MarketOption;
  current: boolean;
  onSelect: (marketId: string) => void;
  align: "left" | "right";
}) {
  const leading = align === "left";
  return (
    <button
      type="button"
      onClick={() => onSelect(option.marketId)}
      aria-current={current || undefined}
      className={[
        "mt-1.5 flex w-full items-baseline gap-3 text-left active:opacity-70",
        leading ? "" : "flex-row-reverse text-right",
      ].join(" ")}
    >
      <span
        className={[
          "min-w-0 flex-1 truncate text-[13px]",
          current ? "font-semibold text-ink" : "text-muted",
        ].join(" ")}
      >
        {option.title}
      </span>
      <span
        className={[
          "tnum shrink-0 font-mono text-[13px]",
          current ? "text-ink" : "text-muted",
        ].join(" ")}
      >
        {pct(option.yes)}%
      </span>
    </button>
  );
}

/** Two probabilities, normalised, with the left one's share of the bar. */
function share(leftYes: number, rightYes: number): number {
  const sum = leftYes + rightYes;
  if (sum <= 0) return 50;
  return Math.min(100, Math.max(0, (leftYes / sum) * 100));
}

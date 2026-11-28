import { AsimovMark } from "@/components/AsimovMark";

/**
 * The product, drawn rather than screenshotted.
 *
 * A screenshot would be a bitmap of yesterday's prices and would go stale in the
 * diff; this is the real type, the real bars and the real frame, so it matches
 * every other screen by construction. The numbers are an example and the card
 * says so, because a landing page showing a live quote would be a claim about a
 * market that this page never asked Jupiter for.
 */
export function PhoneCard() {
  return (
    <div className="relative mx-auto w-full max-w-[332px]">
      <div className="rounded-[42px] border border-line bg-surface p-[10px] shadow-[0_40px_90px_-50px_rgba(0,0,0,0.95)]">
        <div className="overflow-hidden rounded-[34px] bg-canvas">
          {/* Screen: the one object that has to read as the app at a glance. */}
          <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
            <div className="flex items-center gap-2">
              <AsimovMark className="h-6 w-6 text-ink" />
              <span className="label text-[9px] text-ink">Markets</span>
            </div>
            <span className="label text-[8px] text-dim">Example</span>
          </div>

          <div className="ticks h-px w-full opacity-70" />

          <div className="px-3 pb-4 pt-3">
            <div className="border border-line bg-surface p-3">
              <p className="label text-[8px] text-signal">Politics</p>
              <p className="mt-2 text-[15px] font-medium leading-[1.25] tracking-[-0.01em] text-ink">
                Will the incumbent win the general election?
              </p>

              <div className="mt-3 space-y-2">
                <Outcome label="Yes" cents={63} fill="signal" />
                <Outcome label="No" cents={37} fill="dim" />
              </div>

              <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2.5">
                <span className="label text-[8px] text-dim">24h vol</span>
                <span className="tnum font-mono text-[10px] text-muted">$182,400</span>
              </div>
            </div>

            <div className="mt-2.5 plate flex items-center justify-center py-2.5">
              <span className="label text-[9px]">Buy yes · $5 min</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One side of the book: the probability, the bar that lengths it, the price. */
function Outcome({ label, cents, fill }: { label: string; cents: number; fill: "signal" | "dim" }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-7 shrink-0 text-[11px] font-medium text-muted">{label}</span>
      <span className="relative h-[6px] flex-1 overflow-hidden bg-raised">
        <span
          className={fill === "signal" ? "absolute inset-y-0 left-0 bg-signal" : "absolute inset-y-0 left-0 bg-dim"}
          style={{ width: `${cents}%` }}
        />
      </span>
      <span className="tnum w-9 shrink-0 text-right font-mono text-[11px] text-ink">{cents}¢</span>
    </div>
  );
}

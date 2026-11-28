"use client";

import { useState } from "react";
import { TradePanel } from "@/components/TradePanel";
import { cents } from "@/lib/format";

/**
 * The ticket, plus the bar that keeps it in reach. jup.ag never lets Yes and No leave the
 * screen; on a market page the panel is below the outcome strip, so a thumb reaching to
 * act would have had to scroll first.
 */
export function TradeStudio({
  marketId,
  status,
  yesPrice,
  noPrice,
  initialSide = "yes",
}: {
  marketId: string;
  status: "open" | "closed" | "cancelled";
  yesPrice: number;
  noPrice: number;
  initialSide?: "yes" | "no";
}) {
  const [side, setSide] = useState<"yes" | "no">(initialSide);

  const pick = (next: "yes" | "no") => {
    setSide(next);
    document.getElementById("ticket")?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <>
      <TradePanel
        marketId={marketId}
        status={status}
        yesPrice={yesPrice}
        noPrice={noPrice}
        side={side}
        onSideChange={setSide}
      />

      {/* Above the dock, which is 86px plus the safe area. Sticky rather than fixed so it
          stays inside the 520px shell instead of spanning the desktop window. */}
      <div className="sticky bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 mx-4 mt-5">
        <div className="flex items-stretch gap-px border border-line bg-line">
          {(["yes", "no"] as const).map((s, i) => {
            const price = s === "yes" ? yesPrice : noPrice;
            const on = s === side;
            return (
              <button
                key={s}
                type="button"
                onClick={() => pick(s)}
                aria-pressed={on}
                className={[
                  "flex flex-1 items-center justify-between px-3 py-2.5",
                  i === 0 ? "" : "",
                  on ? "bg-ink text-canvas" : "bg-surface text-ink active:bg-raised",
                ].join(" ")}
              >
                <span className="label">{s}</span>
                <span className="tnum font-mono text-[13px]">{cents(price)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

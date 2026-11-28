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

      {/* Above the dock, which is 86px plus the safe area. Fixed, not sticky: sticky keeps it
          only while its flow position is in view, and it sits near the ticket, so it used to
          disappear halfway down the page. Centred and capped to the shell width so it does
          not stretch across a desktop window. */}
      <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 mx-auto w-[calc(100%-32px)] max-w-[488px]">
        <div className="flex items-stretch gap-px overflow-hidden rounded-md border border-line bg-line">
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

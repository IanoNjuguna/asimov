"use client";

import { useEffect, useRef, useState } from "react";
import { TradePanel } from "@/components/TradePanel";
import { cents } from "@/lib/format";

/**
 * The ticket, and a shortcut to it.
 *
 * Two fixes met here and disagreed. The bar exists so Yes and No never leave reach on a
 * phone; the ticket already carries the same two buttons at the same prices, so having both
 * on screen at once showed two primary actions and let the floating one sit over the
 * ticket's own confirmation button.
 *
 * Both are right, so the bar is conditional: it appears only once the ticket has scrolled
 * out of view, and it never appears while the real controls are visible. Tapping it scrolls
 * the ticket back, which hides the bar again. One action at a time, always reachable.
 */
export function TradeStudio({
  marketId,
  status,
  yesPrice,
  noPrice,
  initialSide = "yes",
  initialAmount,
}: {
  marketId: string;
  status: "open" | "closed" | "cancelled";
  yesPrice: number;
  noPrice: number;
  initialSide?: "yes" | "no";
  /** A copied fill's size, so the ticket opens on their position rather than the $5 default. */
  initialAmount?: number;
}) {
  const [side, setSide] = useState<"yes" | "no">(initialSide);
  const [ticketInView, setTicketInView] = useState(true);
  const ticket = useRef<HTMLDivElement | null>(null);

  // The observer reports where the ticket is, not what the reader did: no scroll listener,
  // nothing to throttle, and it is right on the first frame as well as after a resize.
  useEffect(() => {
    const el = ticket.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setTicketInView(entry.isIntersecting), {
      // A sliver of the ticket still counts as "the controls are here".
      threshold: 0.15,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const pick = (next: "yes" | "no") => {
    setSide(next);
    document.getElementById("ticket")?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <>
      <div id="ticket" ref={ticket}>
        <TradePanel
          marketId={marketId}
          status={status}
          yesPrice={yesPrice}
          noPrice={noPrice}
          initialSide={initialSide}
          initialAmount={initialAmount}
          side={side}
          onSideChange={setSide}
        />
      </div>

      {/* Above the dock, which is 86px plus the safe area. Fixed, not sticky: sticky keeps it
          only while its flow position is in view, and it sits near the ticket, so it used to
          disappear halfway down the page. Centred and capped to the shell width so it does
          not stretch across a desktop window. */}
      {!ticketInView && status === "open" ? (
        <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 mx-auto w-[calc(100%-32px)] max-w-[488px]">
          <div className="flex items-stretch gap-2">
            {(["yes", "no"] as const).map((s) => {
              const price = s === "yes" ? yesPrice : noPrice;
              const on = s === side;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => pick(s)}
                  aria-pressed={on}
                  className={["btn flex-1 justify-between", on ? "btn-primary" : "btn-secondary"].join(" ")}
                >
                  <span className="label">{s}</span>
                  <span className="tnum font-mono text-[13px]">{cents(price)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}

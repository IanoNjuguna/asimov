"use client";

import { useEffect, useRef, useState } from "react";
import { Tween } from "@/components/Tween";
import { multiple, pct } from "@/lib/format";
import { deltaCents, showsDelta } from "@/lib/delta";

type Quote = { yes: number; no: number; sellYes: number; sellNo: number };

const POLL_MS = 4000;

/**
 * The figure a reader is watching should answer the market, not the last page load. Four
 * seconds between polls, none while the tab is hidden, and the number eases to its new
 * value through Tween so a change reads as a tick rather than a jump.
 */
export function LiveQuote({
  marketId,
  initial,
  closes,
  refMicro,
}: {
  marketId: string;
  initial: Quote;
  closes: string | null;
  /** The yes price 24 hours ago, in micro dollars. Absent means no honest delta to print. */
  refMicro?: number;
}) {
  // Scoped to the market it was polled for. The page swaps outcomes in place rather than
  // remounting this block, so the state has to say which market it belongs to; a quote with a
  // stale id is simply not this market's quote and the prop wins.
  const [polled, setPolled] = useState<{ marketId: string; quote: Quote }>({ marketId, quote: initial });
  const quote = polled.marketId === marketId ? polled.quote : initial;
  const [pulse, setPulse] = useState(false);
  const pulseTimer = useRef(0);

  useEffect(() => {
    let alive = true;

    const poll = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/quote?id=${encodeURIComponent(marketId)}`, { cache: "no-store" });
        if (!res.ok) return;
        const next = (await res.json()) as Quote;
        if (!alive) return;
        setPolled((prev) => {
          if (prev.marketId === marketId && prev.quote.yes === next.yes && prev.quote.no === next.no) {
            return prev;
          }
          // A change gets a mark for two seconds; the render itself stays pure.
          setPulse(true);
          window.clearTimeout(pulseTimer.current);
          pulseTimer.current = window.setTimeout(() => setPulse(false), 2500);
          return { marketId, quote: next };
        });
      } catch {
        // A failed poll is not worth a message: the next one is four seconds away.
      }
    };

    const id = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.clearTimeout(pulseTimer.current);
    };
  }, [marketId]);

  const spread = (quote.yes - quote.sellYes) / 1e4;

  /* Recomputed on every poll, which is the point: the reference is fixed for the day and the price
     is not, so this number moves while the reader is looking at it. */
  const delta = refMicro === undefined ? null : deltaCents(quote.yes, refMicro);

  return (
    <section className="mt-4 px-4">
      <p className="tnum flex items-baseline gap-0.5 text-[54px] font-extrabold leading-none tracking-[-0.045em]">
        <Tween value={quote.yes} format={(n) => pct(Math.round(n))} />
        {/* The sign belongs to the number: hung off the top edge at 10px it read as a footnote to
              a lone 4 rather than as "four per cent". */}
        <span className="text-[20px] font-extrabold leading-none tracking-[-0.03em] text-dim">%</span>
        {delta !== null && showsDelta(delta) ? (
          <span
            className={[
              "tnum ml-1.5 font-mono text-[15px] leading-none",
              delta > 0 ? "text-yes" : "text-no",
            ].join(" ")}
          >
            <span aria-hidden className="mr-0.5 text-[9px] align-[1px]">
              {delta > 0 ? "▲" : "▼"}
            </span>
            {Math.abs(delta)}¢
            <span className="sr-only"> {delta > 0 ? "up" : "down"} in the last 24 hours</span>
          </span>
        ) : null}
      </p>

      {/* Two short lines instead of one long one. The single line carried six facts at 10px with
          wide tracking, wrapped to two rows anyway, and split a fact across the break. Each line
          below is short enough to stay whole on the narrowest phone.

          The bid and ask are no longer here: the trade bar prints YES and NO in cents, and so does
          the ticket, so this line was the third copy of the same number. What stays is what nothing
          else on the screen says. */}
      <p className="label mt-2 flex items-center gap-1.5 text-muted">
        {pulse ? <span className="live-dot inline-block h-[5px] w-[5px] shrink-0 bg-signal" /> : null}
        <span>
          chance of yes <span aria-hidden className="text-dim">·</span> pays{" "}
          <span className="tnum font-mono">{multiple(quote.yes)}</span>
        </span>
      </p>
      <p className="label mt-1 flex items-center gap-1.5 text-dim">
        <span className="tnum font-mono">spread {spread.toFixed(1)}¢</span>
        {closes ? (
          <>
            <span aria-hidden>·</span>
            <span className="tnum font-mono">closes {closes}</span>
          </>
        ) : null}
      </p>
    </section>
  );
}

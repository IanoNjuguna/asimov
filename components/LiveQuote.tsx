"use client";

import { useEffect, useRef, useState } from "react";
import { Tween } from "@/components/Tween";
import { cents, multiple, pct } from "@/lib/format";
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

      {/* One line, not a four-row ledger. The same numbers were printed five times on this
          page: here, in the ticket's selector, in the outcome strip and twice in the depth
          ladder. This is the one place that states the spread, and the rest defer to it. */}
      <p className="label mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
        {/* Each fact carries its own separator, inside its own span. While the dots were separate
            flex items one of them could wrap alone, which is how a line ended with "NO ·" and the
            next started with "SPREAD". What a dollar pays rides with the chance for the same
            reason: it belongs to that number, not to the line. */}
        <span className="flex items-center gap-1">
          {pulse ? <span className="live-dot inline-block h-[5px] w-[5px] bg-signal" /> : null}
          chance of yes <span aria-hidden className="text-dim">·</span> pays{" "}
          <span className="tnum font-mono text-muted">{multiple(quote.yes)}</span>{" "}
          <span aria-hidden className="text-dim">·</span>
        </span>
        <span>
          <span className="tnum font-mono text-muted">
            {cents(quote.sellYes)}–{cents(quote.yes)}
          </span>{" "}
          yes <span aria-hidden className="text-dim">·</span>
        </span>
        <span>
          <span className="tnum font-mono text-muted">
            {cents(quote.sellNo)}–{cents(quote.no)}
          </span>{" "}
          no <span aria-hidden className="text-dim">·</span>
        </span>
        <span className="tnum font-mono text-dim">
          spread {spread.toFixed(1)}¢
          {closes ? (
            <>
              {" "}
              <span aria-hidden className="text-dim">·</span>
            </>
          ) : null}
        </span>
        {closes ? <span className="tnum font-mono text-dim">closes {closes}</span> : null}
      </p>
    </section>
  );
}

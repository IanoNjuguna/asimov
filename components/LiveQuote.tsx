"use client";

import { useEffect, useRef, useState } from "react";
import { Tween } from "@/components/Tween";
import { cents, pct } from "@/lib/format";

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
}: {
  marketId: string;
  initial: Quote;
  closes: string | null;
}) {
  const [quote, setQuote] = useState<Quote>(initial);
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
        setQuote((prev) => {
          if (prev.yes === next.yes && prev.no === next.no) return prev;
          // A change gets a mark for two seconds; the render itself stays pure.
          setPulse(true);
          window.clearTimeout(pulseTimer.current);
          pulseTimer.current = window.setTimeout(() => setPulse(false), 2500);
          return next;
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

  return (
    <section className="mt-5 flex items-end justify-between gap-4 px-4">
      <div className="min-w-0">
        <p className="tnum flex items-start gap-1 text-[48px] font-extrabold leading-none tracking-[-0.04em]">
          <Tween value={quote.yes} format={(n) => pct(Math.round(n))} />
          <span className="label mt-2 text-dim">%</span>
        </p>
        <p className="label mt-2 flex items-center gap-1.5 text-muted">
          {pulse ? <span className="live-dot inline-block h-[5px] w-[5px] bg-signal" /> : null}
          implied chance of yes
        </p>
      </div>

      <dl className="label shrink-0 text-right leading-[1.9] text-dim">
        <div className="flex justify-end gap-2">
          <dt>yes</dt>
          <dd className="tnum font-mono text-muted">
            {cents(quote.sellYes)}–{cents(quote.yes)}
          </dd>
        </div>
        <div className="flex justify-end gap-2">
          <dt>no</dt>
          <dd className="tnum font-mono text-muted">
            {cents(quote.sellNo)}–{cents(quote.no)}
          </dd>
        </div>
        <div className="flex justify-end gap-2">
          <dt>spread</dt>
          <dd className="tnum font-mono text-muted">{spread.toFixed(1)}¢</dd>
        </div>
        {closes ? (
          <div className="flex justify-end gap-2">
            <dt>closes</dt>
            <dd className="tnum font-mono text-muted">{closes}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";

/**
 * One outcome row, as a client component for one reason: the tap has to be answered before the
 * server answers.
 *
 * The market page costs a queued upstream call to render, and keyless that queue is 2.2s per
 * call. Without a pending state, tapping a row did nothing visible until the route's skeleton
 * replaced the entire screen, which reads as a reload rather than a navigation. `useLinkStatus`
 * reports the pending state of the nearest Link, so the row dims and its left edge takes the
 * spot ink in the same frame as the press.
 *
 * The link also carries the event id, because the row already knows it and the next page would
 * otherwise spend a second queued call asking which event the market belongs to.
 */
export function OutcomeRow({
  marketId,
  eventId,
  title,
  percent,
  width,
  current,
}: {
  marketId: string;
  eventId: string;
  title: string;
  /** Already formatted: `pct` returns the label, and the row only right-aligns it. */
  percent: string;
  width: number;
  current: boolean;
}) {
  return (
    <Link
      href={`/m/${marketId}?e=${encodeURIComponent(eventId)}`}
      aria-current={current || undefined}
      className="relative flex items-center gap-3 px-4 py-2.5"
    >
      <span
        className={[
          "min-w-0 flex-1 truncate text-[13px]",
          current ? "font-semibold text-ink" : "text-muted",
        ].join(" ")}
      >
        {title}
      </span>

      <span className="h-[6px] w-[72px] shrink-0 bg-line" aria-hidden>
        <span
          className={["block h-full", current ? "bg-ink" : "bg-dim"].join(" ")}
          style={{ width: `${width}%` }}
        />
      </span>

      <span
        className={[
          "tnum w-[34px] shrink-0 text-right font-mono text-[13px]",
          current ? "text-ink" : "text-muted",
        ].join(" ")}
      >
        {percent}
      </span>

      <Pending />
    </Link>
  );
}

/** The acknowledgement: the whole row dims, and a 2px edge takes the spot ink. */
function Pending() {
  const { pending } = useLinkStatus();

  return (
    <>
      <span
        aria-hidden
        className={[
          "pointer-events-none absolute inset-0 bg-canvas/55 transition-opacity duration-100",
          pending ? "opacity-100" : "opacity-0",
        ].join(" ")}
      />
      <span
        aria-hidden
        className={[
          "pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-signal transition-opacity duration-100",
          pending ? "opacity-100" : "opacity-0",
        ].join(" ")}
      />
    </>
  );
}

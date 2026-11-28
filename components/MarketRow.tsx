"use client";

import Link from "next/link";
import { useState } from "react";
import { EventThumb } from "@/components/EventThumb";
import { FollowButton } from "@/components/FollowButton";
import { Spec } from "@/components/Spec";
import { cents, closesIn, micro, usd } from "@/lib/format";
import type { FeedEvent, LensKey } from "@/lib/jup";

/** Two rows and a count is what jup.ag shows; the rest are one tap away. */
const VISIBLE = 2;

/** Stagger is capped at the first screen: nothing below the fold waits on an animation. */
const delayFor = (index: number) => ({ animationDelay: `${Math.min(index, 8) * 22}ms` });

/**
 * An event, then its markets as tradeable rows: name, price, and Yes/No on the same
 * line, so a reader can go straight to a side without opening the card first.
 */
export function MarketRow({
  event,
  index = 0,
  now,
  lens = "trending",
}: {
  event: FeedEvent;
  index?: number;
  now: number;
  lens?: LensKey;
}) {
  const [expanded, setExpanded] = useState(false);
  const first = event.markets[0];
  if (!first) return null;

  const markets = expanded ? event.markets : event.markets.slice(0, VISIBLE);
  const hidden = event.markets.length - VISIBLE;
  const vol = micro(event.volume24hr) || micro(event.volumeUsd);

  // State, in the order it matters to a reader: in play beats time, time beats novelty.
  const close = event.metadata.closeTime;
  const msLeft = close ? new Date(close).getTime() - now : null;
  const closingSoon = msLeft !== null && msLeft > 0 && msLeft < 24 * 3_600_000;
  const fresh = event.openedAt !== null && now / 1000 - event.openedAt < 48 * 3600;
  // On their own lens the badge is the lens repeating itself, and thirty-six of them turn
  // the spot ink into texture. Marked where it is news, quiet where it is the filter.
  const markLive = event.isLive && lens !== "live";
  const markNew = fresh && lens !== "new";

  return (
    <article className="feed-card rise border-b border-line" style={delayFor(index)}>
      <div className="flex items-start gap-3 px-4 pt-3.5">
        <Link
          href={`/m/${first.marketId}`}
          className="flex min-w-0 flex-1 items-start gap-3 active:opacity-70"
        >
          <EventThumb
            src={event.metadata.imageUrl}
            alt={event.metadata.title}
            size={40}
            className="mt-0.5 border border-line rounded-md"
          />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[15.5px] font-semibold leading-[1.25] tracking-[-0.005em] text-ink">
              {event.metadata.title}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1">
              {markLive ? <span className="live-dot inline-block h-[5px] w-[5px] rounded-[1px] bg-signal" /> : null}
              <Spec
                items={[
                  { k: event.category },
                  ...(markLive ? [{ k: "live", tone: "signal" as const }] : []),
                  ...(close
                    ? [
                        {
                          k: "closes",
                          v: closesIn(close, now),
                          ...(closingSoon ? { tone: "signal" as const } : {}),
                        },
                      ]
                    : []),
                  ...(markNew ? [{ k: "new", tone: "signal" as const }] : []),
                  ...(event.markets.length > 1 ? [{ k: `${event.markets.length} mkts` }] : []),
                ]}
              />
            </div>
          </div>
        </Link>

        {/* Its own gutter, so the star never nests inside the link. */}
        <div className="-mr-1 shrink-0 pt-0.5">
          <FollowButton
            entry={{
              marketId: first.marketId,
              title: first.title,
              eventTitle: event.metadata.title,
            }}
          />
        </div>
      </div>

      <ul className="pb-1 pt-2.5">
        {markets.map((m) => {
          const yes = m.pricing.buyYesPriceUsd;
          const width = Math.min(100, Math.max(1.5, Math.round((yes / 1e6) * 100)));
          return (
            <li key={m.marketId} className="flex items-center gap-2 px-4 py-[6px]">
              <Link href={`/m/${m.marketId}`} className="min-w-0 flex-1 py-1 active:opacity-70">
                <span className="block truncate text-[12.5px] leading-tight text-muted">{m.title}</span>
                <span className="mt-[6px] block h-px w-full bg-line">
                  <span className="block h-px bg-signal" style={{ width: `${width}%` }} />
                </span>
              </Link>

              <span className="tnum w-[38px] shrink-0 text-right font-mono text-[13px] leading-none text-ink">
                {cents(yes)}
              </span>

              <div className="flex shrink-0 items-center gap-1">
                <SidePill marketId={m.marketId} side="yes" price={yes} />
                <SidePill marketId={m.marketId} side="no" price={m.pricing.buyNoPriceUsd} />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between px-4 pb-3 pt-1">
        {hidden > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="label text-dim active:text-ink"
          >
            {expanded ? "show less" : `show ${hidden} more`} <span aria-hidden>›</span>
          </button>
        ) : event.markets.length > 1 ? (
          <span className="label text-dim">{event.markets.length} markets</span>
        ) : (
          <span />
        )}
        <span className="label text-dim">{usd(vol)} vol</span>
      </div>
    </article>
  );
}

/** One tap to the ticket, on the side that was tapped. */
function SidePill({ marketId, side, price }: { marketId: string; side: "yes" | "no"; price: number }) {
  const primary = side === "yes";
  return (
    <Link
      href={`/m/${marketId}?side=${side}`}
      aria-label={`${primary ? "Yes" : "No"} at ${cents(price)}`}
      className={[
        "label flex h-7 items-center leading-none active:opacity-70",
        primary ? "rounded-md bg-ink px-3 text-canvas" : "rounded-md border border-line px-3 text-muted",
      ].join(" ")}
    >
      {primary ? "Yes" : "No"}
    </Link>
  );
}

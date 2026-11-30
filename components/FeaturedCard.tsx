import Link from "next/link";
import { EventThumb } from "@/components/EventThumb";
import { featuredMarket } from "@/lib/featured";
import { cents, closesLabel, micro, multiple, pct, usd } from "@/lib/format";
import type { FeedEvent } from "@/lib/jup";

/**
 * One object carries the identity of the feed; the list below carries the scanning.
 * Same data as a row, a different amount of air.
 */
export function FeaturedCard({ event, className = "mt-3" }: { event: FeedEvent; className?: string }) {
  const market = featuredMarket(event);
  if (!market) return null;

  const yes = market.pricing.buyYesPriceUsd;
  const no = market.pricing.buyNoPriceUsd;
  const vol = micro(event.volume24hr) || micro(event.volumeUsd);

  return (
    <Link
      href={`/m/${market.marketId}`}
      className={`row-press flex flex-1 flex-col rounded-md border border-line bg-surface p-3 active:bg-raised ${className}`}
    >
      <div className="flex items-start gap-3">
        <EventThumb src={event.metadata.imageUrl} alt={event.metadata.title} size={56} />
        <div className="min-w-0 flex-1">
          {/* The title gets the whole column beside the thumb. The percentage used to sit on
              this line and took 44px of a 137px measure, which cut "November" at "Novemb…"
              on every 390 phone and cut all ten titles at 320. Three lines is the guard for
              a title longer than the card, not the shape of every card. */}
          <p className="line-clamp-3 text-[16px] font-medium leading-[1.28] text-ink max-[359px]:text-[15px]">
            {event.metadata.title}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[11px] uppercase tracking-[0.08em] text-dim">
            {event.isLive ? (
              <span className="flex items-center gap-1 text-signal">
                <span className="live-dot inline-block h-[5px] w-[5px] bg-signal" />
                Live
              </span>
            ) : null}
            <span>{event.category}</span>
            <span aria-hidden>·</span>
            <span className="tnum normal-case tracking-normal">{usd(vol)} 24h</span>
            {event.metadata.closeTime ? (
              <>
                <span aria-hidden>·</span>
                <span className="normal-case tracking-normal">{closesLabel(event.metadata.closeTime)}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div className="mt-auto pt-3">
        {/* The featured outcome names the number: "↓ 55,000" on the left, its price on the
            right. Same column as the prices below, so the card reads down one edge. */}
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-[12px] text-muted">{market.title}</p>
          <p className="tnum shrink-0 text-[26px] font-extrabold leading-none tracking-[-0.03em] text-ink">
            {pct(yes)}
            <span className="text-[14px] font-normal text-dim">%</span>
          </p>
        </div>
        <div className="mt-1.5 grid grid-cols-2 border-t border-line">
          <div className="flex items-baseline justify-between py-2 pr-3">
            <span className="text-[11px] uppercase tracking-[0.08em] text-dim">Yes</span>
            <span className="flex items-baseline gap-1.5">
              <span className="tnum font-mono text-[13px] text-ink">{cents(yes)}</span>
              <span className="tnum font-mono text-[11px] text-dim">{multiple(yes)}</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between border-l border-line py-2 pl-3">
            <span className="text-[11px] uppercase tracking-[0.08em] text-dim">No</span>
            <span className="flex items-baseline gap-1.5">
              <span className="tnum font-mono text-[13px] text-ink">{cents(no)}</span>
              <span className="tnum font-mono text-[11px] text-dim">{multiple(no)}</span>
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

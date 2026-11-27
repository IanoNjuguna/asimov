import Link from "next/link";
import { Spec } from "@/components/Spec";
import { cents, closesIn, micro, pct, usd } from "@/lib/format";
import type { JupEvent } from "@/lib/jup";

function headline(event: JupEvent) {
  const open = event.markets.filter((m) => m.status === "open" && m.result === null);
  const pool = open.length ? open : event.markets;
  // The most contested market is the interesting one to headline.
  return pool.reduce((best, m) => {
    const d = Math.abs(m.pricing.buyYesPriceUsd - 500_000);
    const bd = Math.abs(best.pricing.buyYesPriceUsd - 500_000);
    return d < bd ? m : best;
  }, pool[0]);
}

export function MarketRow({ event, now }: { event: JupEvent; now: number }) {
  const m = headline(event);
  if (!m) return null;

  const yes = m.pricing.buyYesPriceUsd;
  const no = m.pricing.buyNoPriceUsd;
  const vol = micro(event.volume24hr) || micro(event.volumeUsd);
  const width = Math.min(100, Math.max(2, Math.round((yes / 1e6) * 100)));

  return (
    <Link
      href={`/m/${m.marketId}`}
      className="row-press flex items-start gap-3 border-b border-line px-4 py-3.5 active:bg-surface"
    >
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[15.5px] font-semibold leading-[1.25] tracking-[-0.005em] text-ink">
          {event.metadata.title}
        </p>
        <Spec
          className="mt-2"
          items={[
            { k: event.category },
            { k: `${usd(vol)} 24h` },
            ...(event.metadata.closeTime
              ? [{ k: `closes ${closesIn(event.metadata.closeTime, now)}` }]
              : []),
          ]}
        />
      </div>

      {/* Polarity by fill, not hue: YES is the paper block, NO is a hairline. */}
      <div className="w-[64px] shrink-0 text-right">
        <p className="tnum flex items-start justify-end gap-1 text-[23px] font-extrabold leading-none tracking-[-0.03em] text-ink">
          {pct(yes)}
          <span className="label mt-1 text-dim">%</span>
        </p>
        <div className="mt-2 h-[3px] w-full bg-line">
          <div className="h-full bg-signal" style={{ width: `${width}%` }} />
        </div>
        <p className="tnum mt-[6px] font-mono text-[10px] leading-none text-dim">NO {cents(no)}</p>
      </div>
    </Link>
  );
}

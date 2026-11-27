import Link from "next/link";
import { notFound } from "next/navigation";
import { Seal } from "@/components/Seal";
import { Spec } from "@/components/Spec";
import { TradePanel } from "@/components/TradePanel";
import { cents, closesIn, micro, pct, usd } from "@/lib/format";
import { requestClock } from "@/lib/clock";
import { connection } from "next/server";
import { getEvent, getMarket, getOrderbook } from "@/lib/jup";

// Live prices: render with data instead of a shell, which is what this surface is for.
export const instant = false;

function Depth({ levels }: { levels: [number, number][] }) {
  const top = [...levels].sort((a, b) => b[0] - a[0]).slice(0, 5);
  const max = Math.max(1, ...top.map((l) => l[1]));
  if (!top.length) return <p className="label mt-2 text-dim">No resting orders</p>;
  return (
    <ul className="mt-2 space-y-[3px]">
      {top.map(([price, size]) => (
        <li
          key={price}
          className="relative flex items-center justify-between overflow-hidden px-1.5 py-[3px]"
        >
          <span
            className="absolute inset-y-0 left-0 bg-ink/12"
            style={{ width: `${(size / max) * 100}%` }}
          />
          <span className="tnum relative font-mono text-[11px] text-muted">{price}¢</span>
          <span className="tnum relative font-mono text-[11px] text-ink">
            {Math.round(size).toLocaleString()}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Same reason as the feed: the clock is request-time, never prerendered.
  await connection();
  const now = requestClock();

  let market, event, book;
  try {
    market = await getMarket(id);
    event = await getEvent(market.eventId);
    book = await getOrderbook(id).catch(() => null);
  } catch {
    notFound();
  }

  const yes = market.pricing.buyYesPriceUsd;
  const no = market.pricing.buyNoPriceUsd;
  const spread = (market.pricing.buyYesPriceUsd - market.pricing.sellYesPriceUsd) / 1e4;

  return (
    <article>
      <div className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-3">
        <Link href="/" className="label text-muted active:text-ink">
          ‹ Markets
        </Link>
        <Spec items={[{ k: event?.category ?? "market" }, { k: "solana" }]} />
      </div>
      <div className="ticks h-px w-full opacity-70" />

      <header className="mt-4 flex items-start justify-between gap-3 px-4">
        <div className="min-w-0 flex-1">
          <p className="label text-dim">{event?.metadata.title}</p>
          <h1 className="mt-2 text-[23px] font-extrabold leading-[1.05] tracking-[-0.02em]">
            {market.title}
          </h1>
        </div>
        <Seal className="mt-1 h-[84px] w-[84px] shrink-0 text-muted" />
      </header>

      <section className="mt-4 px-4">
        <Spec
          items={[
            { k: "badge", v: market.marketId },
            ...(event?.metadata.closeTime
              ? [
                  {
                    k: "closes",
                    v: closesIn(event.metadata.closeTime, now),
                    // Urgency is the one state worth a colour, so it only fires inside a day.
                    tone:
                      new Date(event.metadata.closeTime).getTime() - now < 86_400_000
                        ? ("signal" as const)
                        : undefined,
                  },
                ]
              : []),
            ...(event ? [{ k: "vol", v: usd(micro(event.volume24hr ?? event.volumeUsd)) }] : []),
          ]}
        />
      </section>

      <section className="mt-5 border-y border-line px-4 py-4">
        <div className="flex items-end justify-between">
          <div>
            <p className="label text-dim">Yes</p>
            <p className="tnum flex items-start gap-1 text-[46px] font-extrabold leading-none tracking-[-0.035em]">
              {pct(yes)}
              <span className="label mt-2.5 text-dim">%</span>
            </p>
          </div>
          <div className="pb-1 text-right">
            <p className="label text-dim">No</p>
            <p className="tnum mt-1.5 font-mono text-[17px] leading-none text-ink">{cents(no)}</p>
            <p className="label mt-2 text-dim">spread {spread.toFixed(1)}¢</p>
          </div>
        </div>
        <div className="mt-3 h-[3px] w-full bg-line">
          <div className="h-full bg-signal" style={{ width: `${Math.round((yes / 1e6) * 100)}%` }} />
        </div>
        <div className="mt-2 flex justify-between">
          <p className="label text-dim">buy {cents(yes)}</p>
          <p className="label text-dim">sell {cents(market.pricing.sellYesPriceUsd)}</p>
        </div>
      </section>

      <TradePanel yesPrice={yes} noPrice={no} />

      {book ? (
        <section className="mx-4 mt-6 grid grid-cols-2 gap-4">
          <div>
            <p className="label border-b border-line pb-1.5 text-dim">YES depth</p>
            <Depth levels={book.yes} />
          </div>
          <div>
            <p className="label border-b border-line pb-1.5 text-dim">NO depth</p>
            <Depth levels={book.no} />
          </div>
        </section>
      ) : null}

      <section className="mx-4 mt-6 pb-8">
        <div className="plate flex items-center justify-between px-2 py-1.5">
          <span className="label">Resolution</span>
          <span className="label">rules ✳ source</span>
        </div>
        <p className="mt-2.5 whitespace-pre-line text-[13px] leading-relaxed text-muted">
          {market.rulesPrimary || "Rules are published on the underlying market."}
        </p>
      </section>
    </article>
  );
}

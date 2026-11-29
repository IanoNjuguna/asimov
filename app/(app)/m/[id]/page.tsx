import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EventThumb } from "@/components/EventThumb";
import { AsimovMark } from "@/components/AsimovMark";
import { OutcomeStrip } from "@/components/OutcomeStrip";
import { TradeStudio } from "@/components/TradeStudio";
import { LiveQuote } from "@/components/LiveQuote";
import { EventChart } from "@/components/EventChart";
import { closesIn } from "@/lib/format";
import { requestClock } from "@/lib/clock";
import { getEvent, getMarket, getOrderbook, type JupEvent, type JupMarket } from "@/lib/jup";
import { getEventSeries } from "@/lib/history";
import { topLevels, totalSize } from "@/lib/book";
import { connection } from "next/server";

// Live prices: render with data instead of a shell, which is what this surface is for.
export const instant = false;

/**
 * A depth ladder, not a highlight: a real header row, fixed row heights so the two
 * sides share a baseline, and a 2px rule whose length is the size.
 */
function Depth({ levels }: { levels: [number, number][] }) {
  // One row per price level: the venue sends fills, so four entries at 100c are one row of 100c.
  const top = topLevels(levels);
  const max = Math.max(1, ...top.map((l) => l[1]));

  return (
    <div>
      <div className="label flex items-baseline justify-between border-b border-line pb-1 text-dim">
        <span>price</span>
        <span>size</span>
      </div>

      {top.length ? (
        <ul className="mt-1">
          {top.map(([price, size]) => (
            <li key={price} className="py-[3px]">
              <div className="flex items-baseline justify-between">
                <span className="tnum font-mono text-[11px] text-muted">{price}¢</span>
                <span className="tnum font-mono text-[11px] text-ink">{Math.round(size).toLocaleString()}</span>
              </div>
              <div className="mt-1 h-[2px] w-full bg-line/40">
                <div className="h-full bg-ink/25" style={{ width: `${(size / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="label py-2 text-dim">no resting orders</p>
      )}
    </div>
  );
}

// Book sizes are contract counts, and six digits of them read as noise in a summary line.
const compact = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n));

/**
 * The chart is the expensive block: the venue's series for every outcome of the event, fetched
 * from a different host than the one that priced the page. Behind its own boundary, so the
 * price and the outcome rows are readable while it resolves.
 */
async function ChartBlock({ event, id, initialRange }: { event: JupEvent | null; id: string; initialRange: "1W" }) {
  const series = event ? await getEventSeries(event.eventId, initialRange, event).catch(() => []) : [];
  return (
    <EventChart
      eventId={event?.eventId ?? id}
      initial={series}
      volume={event?.volume24hr}
      initialRange={initialRange}
    />
  );
}

/** The book is optional data behind a disclosure: never let it hold the page. */
async function BookBlock({ marketId }: { marketId: string }) {
  const book = await getOrderbook(marketId).catch(() => null);
  if (!book) return null;

  return (
    <details className="mx-4 mt-6 border-t border-line pt-3">
      <summary className="label flex cursor-pointer items-baseline justify-between text-dim">
        <span>order book</span>
        <span className="tnum font-mono">
          {compact(totalSize(book.yes))} yes · {compact(totalSize(book.no))} no
        </span>
      </summary>
      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden bg-line">
        <div className="bg-surface px-3 pb-3 pt-2.5">
          <h2 className="label mb-1.5 text-dim">yes depth</h2>
          <Depth levels={book.yes} />
        </div>
        <div className="bg-surface px-3 pb-3 pt-2.5">
          <h2 className="label mb-1.5 text-dim">no depth</h2>
          <Depth levels={book.no} />
        </div>
      </div>
    </details>
  );
}

export default async function MarketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ side?: string; e?: string }>;
}) {
  const { id } = await params;
  const { side, e } = await searchParams;
  // Same reason as the feed: the clock is request-time, never prerendered.
  await connection();
  const now = requestClock();

  /**
   * The strip hands over the event id it already knows, which turns two queued upstream calls
   * into one before anything can paint. Keyless, each call is 2.2s in the serialised queue, so
   * this is the difference between a screen that fills in and a screen that reloads. A link
   * from anywhere else arrives without it and takes the old path.
   */
  let market: JupMarket | undefined;
  let event: JupEvent | undefined;

  try {
    if (e) {
      event = await getEvent(e);
      market = event.markets.find((m) => m.marketId === id);
      if (!market) market = await getMarket(id);
    } else {
      market = await getMarket(id);
      event = await getEvent(market.eventId);
    }
  } catch {
    notFound();
  }

  if (!market) notFound();

  const yes = market.pricing.buyYesPriceUsd;
  const no = market.pricing.buyNoPriceUsd;

  // The rules are six paragraphs of venue legal text. The first one is the sentence a
  // reader actually needs before taking a side; the rest is a disclosure, not content.
  const [lead, ...rest] = (market.rulesPrimary || "Rules are published on the underlying market.")
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <article>
      <div className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        <Link href="/markets" className="label text-muted active:text-ink">
          ‹ Markets
        </Link>
        <AsimovMark className="h-7 w-7 text-ink" />
      </div>

      <header className="mt-4 flex items-start gap-3 px-4">
        <EventThumb src={event?.metadata.imageUrl} alt={event?.metadata.title ?? market.title} size={44} />
        <div className="min-w-0">
          <h1 className="text-[23px] font-extrabold leading-[1.05] tracking-[-0.02em]">{event?.metadata.title}</h1>
          <p className="mt-1.5 font-mono text-[12px] text-muted">{market.title}</p>
        </div>
      </header>

      <LiveQuote
        marketId={id}
        initial={{
          yes: market.pricing.buyYesPriceUsd,
          no: market.pricing.buyNoPriceUsd,
          sellYes: market.pricing.sellYesPriceUsd,
          sellNo: market.pricing.sellNoPriceUsd,
        }}
        closes={event?.metadata.closeTime ? closesIn(event.metadata.closeTime, now) : null}
      />

      <Suspense fallback={<div className="breathe mx-4 mt-5 h-[176px] rounded-md border border-line bg-surface" />}>
        <ChartBlock event={event ?? null} id={id} initialRange="1W" />
      </Suspense>

      {event ? (
        <OutcomeStrip markets={event.markets} currentId={id} eventId={event.eventId} />
      ) : null}

      <TradeStudio
        marketId={id}
        status={market.status}
        yesPrice={yes}
        noPrice={no}
        initialSide={side === "no" ? "no" : "yes"}
      />

      {/* A collapsed disclosure, not a panel. Twelve rows of tiny mono sat between the
          ticket and the rules and nobody read them before trading; the totals answer the
          question the ladder was there to answer. */}
      <Suspense fallback={null}>
        <BookBlock marketId={id} />
      </Suspense>

      <section className="mx-4 mt-6 border-t border-line pt-4 pb-6">
        <h2 className="label text-dim">resolution</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">{lead}</p>

        {rest.length ? (
          <details className="mt-2">
            <summary className="label cursor-pointer text-dim">full rules</summary>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-muted">
              {rest.join("\n\n")}
            </p>
          </details>
        ) : null}
      </section>
    </article>
  );
}

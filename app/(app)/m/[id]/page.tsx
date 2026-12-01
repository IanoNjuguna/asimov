import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarketView } from "@/components/MarketView";
import { EventChart } from "@/components/EventChart";
import { closesIn } from "@/lib/format";
import { requestClock } from "@/lib/clock";
import { getRefs24h } from "@/lib/snapshots";
import { getEvent, getMarket, type JupEvent, type JupMarket } from "@/lib/jup";
import { getEventSeries } from "@/lib/history";
import { marketOptions } from "@/lib/options";
import { MAX_STAKE_USD, MIN_STAKE_USD } from "@/lib/api";
import { connection } from "next/server";

// Live prices: render with data instead of a shell, which is what this surface is for.
export const instant = false;

/**
 * The chart is the expensive block: the venue's series for every outcome of the event, fetched
 * from a different host than the one that priced the page. Behind its own boundary, so the
 * price and the outcome rows are readable while it resolves, and outside the selection because
 * it is keyed by event: switching outcomes never repaints it.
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

/**
 * A probability as a percentage, with the same rule the chart uses: one decimal below one percent,
 * and a floor of "<0.1%" rather than a zero that reads as "nobody is trading this".
 */
function asPct(pctValue: number): string {
  if (!Number.isFinite(pctValue) || pctValue < 0.05) return "<0.1%";
  return pctValue < 1 ? `${pctValue.toFixed(1)}%` : `${Math.round(pctValue)}%`;
}

/**
 * What a search result reads for one market.
 *
 * Every market shares the root title today, so ten thousand pages say "Asimov · Trade headlines" and
 * a query about a specific question can never resolve to one of them. The question and its live
 * probability are the two things a reader searched for, so they lead.
 *
 * A market the venue will not answer for keeps the root metadata: a fallback title that describes a
 * page nobody can see would be worse than a generic one.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const site = process.env.NEXT_PUBLIC_SITE_URL;

  try {
    const market = await getMarket(id);
    const event = await getEvent(market.eventId).catch(() => null);
    // The event is what a reader searches ("2028 nominee"); the market is which candidate. Both, in
    // that order, because either half alone answers a different question than the one asked.
    const eventTitle = event?.metadata.title;
    const question = market.title;
    const label = eventTitle && eventTitle !== question ? `${eventTitle} · ${question}` : question;
    const pct = asPct(market.pricing.buyYesPriceUsd / 1e4);
    const title = `${label} · ${pct} on Asimov`;
    const description = `The market puts this at ${pct}. Live odds on a question with a deadline, settled in USDC on Solana. One tap to a side, one stake, one signature.`;

    return {
      title,
      description,
      ...(site ? { alternates: { canonical: `${site.replace(/\/+$/, "")}/m/${id}` } } : {}),
      openGraph: { title, description, type: "article" },
      twitter: { card: "summary_large_image", title, description },
    };
  } catch {
    return {};
  }
}

export default async function MarketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ side?: string; e?: string; size?: string }>;
}) {
  const { id } = await params;
  const { side, e, size } = await searchParams;

  /**
   * A copied fill arrives with a size, because the point of the copy is their position, not the
   * ticket's $5 default. The number is clamped to the same floor and cap the ticket enforces, so a
   * hand-typed query cannot open a ticket it would refuse.
   */
  const wanted = Number.parseFloat(size ?? "");
  const initialAmount =
    Number.isFinite(wanted) && wanted > 0
      ? Math.min(MAX_STAKE_USD, Math.max(MIN_STAKE_USD, Math.round(wanted * 100) / 100))
      : undefined;
  // Same reason as the feed: the clock is request-time, never prerendered.
  await connection();
  const now = requestClock();

  /**
   * The strip hands over the event id it already knows, which turns two queued upstream calls
   * into one before anything can paint. A link from anywhere else arrives without it and takes
   * the old path.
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

  /**
   * Every outcome goes across the boundary once, so a tap on a row is a selection rather than a
   * route render. The venue's payload carries pricing, rules and Polymarket identifiers per
   * market; only the drawing fields survive `marketOptions`.
   */
  const options = marketOptions(event?.markets ?? [market]);

  /**
   * The 24h reference for every outcome on this screen, so switching outcomes does not need a
   * request: the map crosses the boundary with the options, and the live quote subtracts from it
   * every time it polls. Empty when there is no honest reference, which is the same as saying
   * this market has not been open for a day under this app.
   */
  const refs = await getRefs24h(options.map((o) => o.marketId));
  const refPrices = Object.fromEntries(refs) as Record<string, number>;

  // The trade bar is fixed above the dock: 44px of button at 86px off the bottom, so it covers
  // 130px and the shell only reserves 106. Without the padding below, the last outcome row and the
  // ticket's own tab row sit under it, unclickable.
  return (
    <article className="pb-8 pt-[calc(env(safe-area-inset-top)+8px)]">
      {/* The page is one question with one live probability. Said in schema, an assistant can quote
          the question and the number instead of describing the app from a screenshot. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Question",
            name: event?.metadata.title ?? market.title,
            acceptedAnswer: {
              "@type": "Answer",
              text: `The market prices this at ${asPct(market.pricing.buyYesPriceUsd / 1e4)}.`,
            },
          }),
        }}
      />
      <MarketView
        eventId={event?.eventId ?? market.eventId}
        eventTitle={event?.metadata.title ?? market.title}
        eventImageUrl={event?.metadata.imageUrl ?? null}
        closes={event?.metadata.closeTime ? closesIn(event.metadata.closeTime, now) : null}
        options={options}
        initialId={market.marketId}
        initialSide={side === "no" ? "no" : "yes"}
        initialAmount={initialAmount}
        refPrices={refPrices}
        chart={
          <Suspense fallback={<div className="breathe mx-4 mt-5 h-[176px] rounded-md border border-line bg-surface" />}>
            <ChartBlock event={event ?? null} id={id} initialRange="1W" />
          </Suspense>
        }
      />
    </article>
  );
}

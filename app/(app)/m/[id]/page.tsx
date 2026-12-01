import { Suspense } from "react";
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

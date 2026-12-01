"use client";

import { useCallback, useState, type ReactNode } from "react";
import { EventThumb } from "@/components/EventThumb";
import { LiveQuote } from "@/components/LiveQuote";
import { DuelBar } from "@/components/DuelBar";
import { OutcomeStrip } from "@/components/OutcomeStrip";
import { TradeStudio } from "@/components/TradeStudio";
import { BookPanel } from "@/components/BookPanel";
import { RulesBlock } from "@/components/RulesBlock";
import { findOption, type MarketOption } from "@/lib/options";

/**
 * The market, as one client surface: the tap on an outcome row is a selection, not a route.
 *
 * It used to be a `<Link>`, so every sibling bought a full server render (event, chart, book,
 * ticket) and replaced the screen with `loading.tsx` while it resolved. Everything that render
 * fetched is already in the event payload, which is why the options cross this boundary once
 * and the swap is local afterwards.
 *
 * What genuinely differs per outcome is three things: the title, the four prices, and the rules.
 * So the chart is passed in as a child from the server (it is fetched by EVENT id and never
 * changes here), the strip and the header stay put, and the blocks that belong to one market
 * are keyed by its id so their own state resets instead of bleeding across outcomes.
 *
 * The URL follows the selection through `replaceState`, not `pushState`: a copied link and a
 * reload still land on the market on screen, and Back still leaves for the feed rather than
 * walking back through every row the reader tapped. Next's own history state is carried over,
 * because dropping it breaks the router's idea of where it is.
 */
export function MarketView({
  eventId,
  eventTitle,
  eventImageUrl,
  closes,
  options,
  initialId,
  initialSide,
  initialAmount,
  chart,
  refPrices,
}: {
  eventId: string;
  eventTitle: string;
  eventImageUrl: string | null;
  closes: string | null;
  options: MarketOption[];
  initialId: string;
  initialSide: "yes" | "no";
  /** A copied fill's size, so the ticket opens on their position rather than the $5 default. */
  initialAmount?: number;
  /** The event's chart, rendered on the server: the same series for every outcome. */
  chart: ReactNode;
  /** 24h reference per outcome, in micro dollars. Absent means no honest delta to print. */
  refPrices?: Record<string, number>;
}) {
  const [selectedId, setSelectedId] = useState(initialId);

  const select = useCallback(
    (marketId: string) => {
      setSelectedId(marketId);

      const url = new URL(window.location.href);
      url.pathname = `/m/${encodeURIComponent(marketId)}`;
      url.searchParams.set("e", eventId);
      window.history.replaceState(window.history.state, "", url);
    },
    [eventId],
  );

  const selected = findOption(options, selectedId);
  if (!selected) return null;

  return (
    <>
      {/* The name is a name, not a poster. It was 23px bold with a 44px thumbnail, which on a long
          question took three lines and pushed the number the page is about below the fold. Every
          finance screen in the reference set does the opposite: a small title, then the price as
          the largest thing on the screen. */}
      <header className="mt-3 px-4">
        <div className="flex items-center gap-2">
          <EventThumb
            src={eventImageUrl}
            alt={eventTitle}
            size={20}
            className="shrink-0 rounded-[2px] border border-line"
          />
          <h1 className="line-clamp-2 min-w-0 text-[17px] font-semibold leading-[1.2] tracking-[-0.01em] text-ink">
            {eventTitle}
          </h1>
        </div>
        <p className="mt-1 truncate font-mono text-[12px] text-muted">{selected.title}</p>
      </header>

      {/* Not remounted, so a swap keeps the ticket's stake and the side the reader picked: the
          children scope their own per-market state to the market id instead. */}
      <LiveQuote
        marketId={selected.marketId}
        initial={{
          yes: selected.yes,
          no: selected.no,
          sellYes: selected.sellYes,
          sellNo: selected.sellNo,
        }}
        closes={closes}
        refMicro={refPrices?.[selectedId]}
      />

      {chart}

      {/* Two outcomes get the head-to-head bar, which is also the selector. The strip below is the
          same two names a second time, so it only appears when there are three or more. */}
      {options.length === 2 && options.some((o) => o.yes > 0) ? (
        <DuelBar options={options} currentId={selected.marketId} onSelect={select} />
      ) : (
        <OutcomeStrip options={options} currentId={selected.marketId} onSelect={select} />
      )}

      <TradeStudio
        marketId={selected.marketId}
        status={selected.status}
        yesPrice={selected.yes}
        noPrice={selected.no}
        initialSide={initialSide}
        initialAmount={initialAmount}
      />

      {/* A collapsed disclosure, not a panel. Twelve rows of tiny mono sat between the
          ticket and the rules and nobody read them before trading; the totals answer the
          question the ladder was there to answer. It is also the one block the page does not
          arrive holding, so it fetches on open rather than with the swap. */}
      <BookPanel marketId={selected.marketId} />

      <RulesBlock marketId={selected.marketId} lead={selected.rulesLead} hasMore={selected.hasMoreRules} />
    </>
  );
}

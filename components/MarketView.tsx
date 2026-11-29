"use client";

import { useCallback, useState, type ReactNode } from "react";
import { EventThumb } from "@/components/EventThumb";
import { LiveQuote } from "@/components/LiveQuote";
import { OutcomeStrip } from "@/components/OutcomeStrip";
import { TradeStudio } from "@/components/TradeStudio";
import { BookPanel } from "@/components/BookPanel";
import { findOption, splitRules, type MarketOption } from "@/lib/options";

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
  chart,
}: {
  eventId: string;
  eventTitle: string;
  eventImageUrl: string | null;
  closes: string | null;
  options: MarketOption[];
  initialId: string;
  initialSide: "yes" | "no";
  /** The event's chart, rendered on the server: the same series for every outcome. */
  chart: ReactNode;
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

  const { lead, rest } = splitRules(selected.rulesPrimary);

  return (
    <>
      <header className="mt-4 flex items-start gap-3 px-4">
        <EventThumb src={eventImageUrl} alt={eventTitle} size={44} />
        <div className="min-w-0">
          <h1 className="text-[23px] font-extrabold leading-[1.05] tracking-[-0.02em]">{eventTitle}</h1>
          <p className="mt-1.5 font-mono text-[12px] text-muted">{selected.title}</p>
        </div>
      </header>

      {/* Not remounted: a keyed swap here appended the new block and left the old one on
          screen. The children scope their own state to the market id instead, which is the
          same reset without depending on a remount. */}
      <LiveQuote
        marketId={selected.marketId}
        initial={{
          yes: selected.yes,
          no: selected.no,
          sellYes: selected.sellYes,
          sellNo: selected.sellNo,
        }}
        closes={closes}
      />

      {chart}

      <OutcomeStrip options={options} currentId={selected.marketId} onSelect={select} />

      <TradeStudio
        marketId={selected.marketId}
        status={selected.status}
        yesPrice={selected.yes}
        noPrice={selected.no}
        initialSide={initialSide}
      />

      {/* A collapsed disclosure, not a panel. Twelve rows of tiny mono sat between the
          ticket and the rules and nobody read them before trading; the totals answer the
          question the ladder was there to answer. It is also the one block the page does not
          arrive holding, so it fetches on open rather than with the swap. */}
      <BookPanel marketId={selected.marketId} />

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
    </>
  );
}

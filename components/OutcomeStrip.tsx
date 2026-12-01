"use client";

import { useState } from "react";
import { OutcomeRow } from "@/components/OutcomeRow";
import { pct } from "@/lib/format";
import type { MarketOption } from "@/lib/options";

const MAX_SHOWN = 6;
/** Past this many outcomes a ranking stops being a way to find one. */
const FILTER_AT = 10;

/**
 * The feed row says "12 mkts" and the market page used to be a dead end: one outcome,
 * no way to the siblings. Every sibling is already in the event payload.
 *
 * Rows, not boxes. A strip of bordered cards put twelve more rectangles on a page that
 * already had six panels, and it scrolled sideways so you could never see the ranking.
 * A row per outcome gives one shared left edge, one shared baseline for the number, and
 * a bar whose length makes the ranking readable without reading. The current market is
 * marked by weight and a filled bar, never by a box.
 *
 * A tap selects, it does not navigate. The ranking is computed from the event's own snapshot,
 * so selecting a sibling never reorders the rows: the row under the finger stays under it.
 */
export function OutcomeStrip({
  options,
  currentId,
  onSelect,
}: {
  options: readonly MarketOption[];
  currentId: string;
  onSelect: (marketId: string) => void;
}) {
  // Above the early return, or a swap from one outcome to several would change the hook count.
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const open = options.filter((m) => m.status === "open" && m.result === null);
  if (open.length < 2) return null;

  const ranked = [...open].sort((a, b) => b.yes - a.yes);
  // Sorting by chance ranks fifty-eight candidates; it does not help a reader who arrived with a
  // name in mind. Past a screenful the list gets a field, and while the field has text the list is
  // the answer to that text rather than the top of a ranking.
  const needle = query.trim().toLowerCase();
  const matches = needle ? ranked.filter((m) => m.title.toLowerCase().includes(needle)) : ranked;
  const shown = needle || expanded ? matches : matches.slice(0, MAX_SHOWN);
  const hidden = matches.length - MAX_SHOWN;
  const filterable = ranked.length > FILTER_AT;

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between px-4">
        <h2 className="label text-dim">outcomes</h2>
        <span className="tnum font-mono text-[10px] text-dim">
          {needle ? `${matches.length}/${open.length}` : open.length}
        </span>
      </div>

      <div className="mt-2 border-t border-line">
        {filterable ? (
          <div className="flex items-center gap-2 border-b border-line px-4">
            <label htmlFor="outcome-filter" className="sr-only">
              Filter the {open.length} outcomes by name
            </label>
            <input
              id="outcome-filter"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`filter ${open.length} outcomes`}
              inputMode="search"
              enterKeyHint="search"
              className="h-10 w-full bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
            />
            {/* The field is a rule, like every other field on the paper, so it needs the one
                mark that says "you can type here". */}
            <svg
              aria-hidden
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              className="shrink-0 text-dim"
            >
              <circle cx="6" cy="6" r="4.25" stroke="currentColor" strokeWidth="1.25" />
              <path d="M9.2 9.2 12 12" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
            </svg>
          </div>
        ) : null}

        <ul>
          {shown.map((m) => (
            <li key={m.marketId} className="border-b border-line">
              <OutcomeRow
                title={m.title}
                percent={pct(m.yes)}
                width={Math.min(100, Math.max(2, Math.round((m.yes / 1e6) * 100)))}
                current={m.marketId === currentId}
                onSelect={() => onSelect(m.marketId)}
              />
            </li>
          ))}

          {shown.length === 0 ? (
            <li className="border-b border-line px-4 py-3">
              <p className="label text-dim">nothing here matches that name</p>
            </li>
          ) : null}

          {hidden > 0 && !needle ? (
            <li className="border-b border-line">
              {/* It said "+4 more" and did nothing: a label where a control belonged, on the one
                  screen where the reader is trying to find the outcome they want. */}
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left active:opacity-70"
              >
                <span className="label text-dim">
                  {expanded ? "show fewer" : `show ${hidden} more`}
                </span>
                <span aria-hidden className="label text-dim">
                  {expanded ? "\u2039" : "\u203a"}
                </span>
              </button>
            </li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}

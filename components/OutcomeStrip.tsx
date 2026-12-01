"use client";

import { useState } from "react";
import { OutcomeRow } from "@/components/OutcomeRow";
import { pct } from "@/lib/format";
import type { MarketOption } from "@/lib/options";

const MAX_SHOWN = 6;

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
  const open = options.filter((m) => m.status === "open" && m.result === null);
  if (open.length < 2) return null;

  const ranked = [...open].sort((a, b) => b.yes - a.yes);
  const shown = expanded ? ranked : ranked.slice(0, MAX_SHOWN);
  const hidden = ranked.length - MAX_SHOWN;

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between px-4">
        <h2 className="label text-dim">outcomes</h2>
        <span className="tnum font-mono text-[10px] text-dim">{open.length}</span>
      </div>

      <ul className="mt-2 border-t border-line">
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

        {hidden > 0 ? (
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
    </section>
  );
}

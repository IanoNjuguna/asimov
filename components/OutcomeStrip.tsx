"use client";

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
  const open = options.filter((m) => m.status === "open" && m.result === null);
  if (open.length < 2) return null;

  const ranked = [...open].sort((a, b) => b.yes - a.yes);
  const shown = ranked.slice(0, MAX_SHOWN);
  const hidden = ranked.length - shown.length;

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
          <li className="flex items-center justify-end px-4 py-2">
            <span className="label text-dim">+{hidden} more</span>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

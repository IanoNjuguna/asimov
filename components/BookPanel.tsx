"use client";

import { useEffect, useState } from "react";
import { topLevels, totalSize, type Level } from "@/lib/book";

export type Levels = { yes: Level[]; no: Level[] };

// Book sizes are contract counts, and six digits of them read as noise in a summary line.
const compact = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n));

/**
 * A depth ladder, not a highlight: a real header row, fixed row heights so the two
 * sides share a baseline, and a 2px rule whose length is the size.
 */
function Depth({ levels }: { levels: Level[] }) {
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

/**
 * The book belongs to one market, so it follows the selection like everything else on this
 * page. It is a collapsed disclosure, and it is the only part of a sibling that the page does
 * not already hold, so it is fetched when it is opened rather than with the swap: a reader who
 * never opens it never spends the call.
 *
 * Remounted per market by its parent (`key`), which is what lets "no book yet" be the honest
 * state instead of a ladder for a market that is no longer on screen.
 */
export function BookPanel({ marketId }: { marketId: string }) {
  // Scoped to a market: the page swaps outcomes in place, so a book loaded for the previous
  // outcome is not this outcome's book and the panel shows nothing rather than the wrong ladder.
  const [loaded, setLoaded] = useState<{ marketId: string; levels: Levels } | null>(null);
  const book = loaded?.marketId === marketId ? loaded.levels : null;
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open || book || failed) return;

    let alive = true;

    const load = async () => {
      try {
        const res = await fetch(`/api/book?id=${encodeURIComponent(marketId)}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as Levels;
        if (alive) setLoaded({ marketId, levels: next });
      } catch {
        // A market with no published book is a normal state, not an error to print.
        if (alive) setFailed(true);
      }
    };

    void load();
    return () => {
      alive = false;
    };
  }, [open, book, failed, marketId]);

  if (failed) return null;

  return (
    <details
      className="mx-4 mt-6 border-t border-line pt-3"
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="label flex cursor-pointer items-baseline justify-between text-dim">
        <span>order book</span>
        <span className="tnum font-mono">
          {book ? `${compact(totalSize(book.yes))} yes · ${compact(totalSize(book.no))} no` : null}
        </span>
      </summary>

      {book ? (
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
      ) : (
        // The ladder's own shape, not a spinner: two columns of rows where the depth lands.
        <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden bg-line">
          <div className="bg-surface px-3 pb-3 pt-2.5">
            <div className="breathe h-[92px] bg-surface" />
          </div>
          <div className="bg-surface px-3 pb-3 pt-2.5">
            <div className="breathe h-[92px] bg-surface" />
          </div>
        </div>
      )}
    </details>
  );
}

import Link from "next/link";
import { pct } from "@/lib/format";
import type { JupMarket } from "@/lib/jup";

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
 */
export function OutcomeStrip({ markets, currentId }: { markets: JupMarket[]; currentId: string }) {
  const open = markets.filter((m) => m.status === "open" && m.result === null);
  if (open.length < 2) return null;

  const ranked = [...open].sort((a, b) => b.pricing.buyYesPriceUsd - a.pricing.buyYesPriceUsd);
  const shown = ranked.slice(0, MAX_SHOWN);
  const hidden = ranked.length - shown.length;

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between px-4">
        <h2 className="label text-dim">outcomes</h2>
        <span className="tnum font-mono text-[10px] text-dim">{open.length}</span>
      </div>

      <ul className="mt-2 border-t border-line">
        {shown.map((m) => {
          const on = m.marketId === currentId;
          const width = Math.min(100, Math.max(2, Math.round((m.pricing.buyYesPriceUsd / 1e6) * 100)));
          return (
            <li key={m.marketId} className="border-b border-line">
              <Link
                href={`/m/${m.marketId}`}
                aria-current={on || undefined}
                className="flex items-center gap-3 px-4 py-2.5 active:opacity-70"
              >
                <span
                  className={[
                    "min-w-0 flex-1 truncate text-[13px]",
                    on ? "font-semibold text-ink" : "text-muted",
                  ].join(" ")}
                >
                  {m.title}
                </span>

                <span className="h-[6px] w-[72px] shrink-0 bg-line" aria-hidden>
                  <span
                    className={["block h-full", on ? "bg-ink" : "bg-dim"].join(" ")}
                    style={{ width: `${width}%` }}
                  />
                </span>

                <span
                  className={[
                    "tnum w-[34px] shrink-0 text-right font-mono text-[13px]",
                    on ? "text-ink" : "text-muted",
                  ].join(" ")}
                >
                  {pct(m.pricing.buyYesPriceUsd)}
                </span>
              </Link>
            </li>
          );
        })}

        {hidden > 0 ? (
          <li className="flex items-center justify-end px-4 py-2">
            <span className="label text-dim">+{hidden} more</span>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

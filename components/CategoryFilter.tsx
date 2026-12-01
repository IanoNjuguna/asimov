"use client";

import Link from "next/link";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { LENSES, type CategoryKey, type LensKey } from "@/lib/jup";
import { LENS_COOKIE, feedHref, remember } from "@/lib/feed-filter";

/**
 * The lens: which of a category's markets are worth seeing right now.
 *
 * It used to ask two questions in one sheet, category and lens. The category moved to the strip
 * above the feed, which is one tap and always visible, so this is one question now: Trending, Live,
 * New, or everything. A sheet that still offered nine categories would be a second, slower way to
 * do what the strip already does, and two controls over one dimension is how a reader ends up
 * looking at Sports after tapping All.
 *
 * The lens is a server filter, so Live and New cost a request rather than a pass over whatever
 * happened to load.
 */
export function CategoryFilter({ active, lens }: { active: CategoryKey; lens: LensKey }) {
  const [open, setOpen] = useState(false);
  const currentLens = LENSES.find((l) => l.key === lens) ?? LENSES[0];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Filter: ${currentLens.label}`}
        className="btn btn-secondary gap-2"
      >
        <span className="label text-ink">{currentLens.label}</span>
        <svg
          width="9"
          height="9"
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          className="text-dim"
        >
          <path d="M2 4l3 3 3-3" />
        </svg>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} labelledBy="category-sheet">
        <p id="category-sheet" className="label-lg text-ink">
          show me
        </p>

        <div className="mt-3 grid grid-cols-4 gap-2">
          {LENSES.map((l) => {
            const on = l.key === lens;
            return (
              <Link
                key={l.key}
                href={feedHref(active, l.key)}
                scroll={false}
                onClick={() => {
                  remember(LENS_COOKIE, l.key);
                  setOpen(false);
                }}
                aria-current={on}
                className={[
                  "flex items-center justify-center rounded-md border px-2 py-3",
                  on ? "plate border-ink" : "border-line text-muted active:bg-surface",
                ].join(" ")}
              >
                <span className="label">{l.label}</span>
              </Link>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { CATEGORIES, LENSES, type CategoryKey, type LensKey } from "@/lib/jup";

/** The filter is the app's, not the URL's: the feed route reads these when the URL is bare. */
const CATEGORY_COOKIE = "asimov_category";
const LENS_COOKIE = "asimov_lens";

function remember(key: string, value: string) {
  document.cookie = `${key}=${value}; path=/; max-age=31536000; samesite=lax`;
}

function hrefFor(category: CategoryKey, lens: LensKey) {
  const params = new URLSearchParams();
  if (category !== "all") params.set("c", category);
  if (lens !== "trending") params.set("f", lens);
  const qs = params.toString();
  // The feed lives at /markets. "/" is the landing page, so a filter that points there
  // drops the reader out of the product entirely.
  return qs ? `/markets?${qs}` : "/markets";
}

/**
 * Two questions in one sheet: which markets (category) and which of them are worth seeing
 * right now (lens). The lens is a server filter, so Live and New cost a request rather than
 * a client-side pass over what happened to load.
 */
export function CategoryFilter({ active, lens }: { active: CategoryKey; lens: LensKey }) {
  const [open, setOpen] = useState(false);
  const current = CATEGORIES.find((c) => c.key === active) ?? CATEGORIES[0];
  const currentLens = LENSES.find((l) => l.key === lens) ?? LENSES[0];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Filter: ${current.label}, ${currentLens.label}`}
        className="flex items-center gap-2 border border-line px-3 py-[9px] active:bg-surface"
      >
        <span className="label text-ink">{current.label}</span>
        {lens !== "trending" ? (
          <span className="label text-signal">{currentLens.label}</span>
        ) : null}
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
                href={hrefFor(active, l.key)}
                scroll={false}
                onClick={() => {
                  remember(LENS_COOKIE, l.key);
                  setOpen(false);
                }}
                aria-current={on}
                className={[
                  "flex items-center justify-center border px-2 py-3",
                  on ? "plate border-ink" : "border-line text-muted active:bg-surface",
                ].join(" ")}
              >
                <span className="label">{l.label}</span>
              </Link>
            );
          })}
        </div>

        <p className="label mt-5 text-dim">category</p>

        <div className="mt-2 grid grid-cols-2 gap-2">
          {CATEGORIES.map((c) => {
            const on = c.key === active;
            return (
              <Link
                key={c.key}
                href={hrefFor(c.key, lens)}
                scroll={false}
                onClick={() => {
                  remember(CATEGORY_COOKIE, c.key);
                  setOpen(false);
                }}
                aria-current={on}
                className={[
                  "flex items-center justify-between border px-3 py-3",
                  on ? "plate border-ink" : "border-line text-muted active:bg-surface",
                ].join(" ")}
              >
                <span className="label">{c.label}</span>
                {on ? <span className="label text-[9px] opacity-60">now</span> : null}
              </Link>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

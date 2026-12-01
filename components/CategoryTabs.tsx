"use client";

import Link from "next/link";
import { CATEGORIES, type CategoryKey, type LensKey } from "@/lib/jup";
import { CATEGORY_COOKIE, feedHref, remember } from "@/lib/feed-filter";

/**
 * Categories as a strip you can see, not a list you have to open.
 *
 * The sheet beside it still sets the lens, which is the right shape for the rarer question ("what
 * is live, what is new"). The common question is "show me sports", and answering that with a sheet,
 * a choice and a close is three taps for something both venues do in one. So the eight categories
 * sit here as chips and the sheet keeps the lens.
 *
 * The lens travels in every href: choosing Sports while the feed is filtered to Live must not
 * quietly unfilter it. The chip also writes the category cookie, because `/markets` with no `c`
 * means "whatever you chose last time", which is wrong the moment the choice is All.
 */
export function CategoryTabs({ active, lens }: { active: CategoryKey; lens: LensKey }) {
  return (
    <nav
      aria-label="Categories"
      className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2 pt-1"
    >
      {CATEGORIES.map((category) => {
        const current = category.key === active;
        return (
          <Link
            key={category.key}
            href={feedHref(category.key, lens)}
            scroll={false}
            aria-current={current ? "page" : undefined}
            onClick={() => remember(CATEGORY_COOKIE, category.key)}
            className={[
              "btn btn-xs shrink-0",
              current ? "btn-secondary border-ink text-ink" : "btn-quiet text-dim",
            ].join(" ")}
          >
            {category.label}
          </Link>
        );
      })}
    </nav>
  );
}

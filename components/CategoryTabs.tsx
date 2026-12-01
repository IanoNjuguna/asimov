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
 *
 * The strip loops. A row of chips wider than the phone, with its scrollbar hidden, reads as the
 * whole offer: a reader never learns there is a Sports behind Politics. The track is drawn twice and
 * translated by half its width, which loops seamlessly with no JavaScript. The second copy is
 * aria-hidden and out of the tab order because it is the same eight links. It stops under a hand, a
 * cursor or a focused chip, and under reduced motion the animation gives way to a plain scroll.
 */
function Chips({ active, lens, copy }: { active: CategoryKey; lens: LensKey; copy: boolean }) {
  return (
    <>
      {CATEGORIES.map((category) => {
        const current = category.key === active;
        return (
          <Link
            key={category.key}
            href={feedHref(category.key, lens)}
            scroll={false}
            aria-current={current ? "page" : undefined}
            aria-hidden={copy || undefined}
            tabIndex={copy ? -1 : undefined}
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
    </>
  );
}

export function CategoryTabs({ active, lens }: { active: CategoryKey; lens: LensKey }) {
  return (
    <nav aria-label="Categories" className="marquee overflow-hidden pb-2 pt-1">
      <div className="marquee-track flex w-max gap-1.5 pl-4 pr-4">
        <Chips active={active} lens={lens} copy={false} />
        <Chips active={active} lens={lens} copy />
      </div>
    </nav>
  );
}

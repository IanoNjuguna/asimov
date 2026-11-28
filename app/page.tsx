import Link from "next/link";
import { CategoryFilter } from "@/components/CategoryFilter";
import { SearchSheet } from "@/components/SearchSheet";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { pickTop } from "@/components/FeaturedCard";
import { FollowingCard } from "@/components/FollowingCard";
import { Feed } from "@/components/Feed";
import { AsimovMark } from "@/components/AsimovMark";
import { requestClock } from "@/lib/clock";
import { CATEGORIES, getFeedPage, type CategoryKey, type FeedPage } from "@/lib/jup";
import { connection } from "next/server";
import { cookies } from "next/headers";

// Live prices: render with data instead of a shell, which is what this surface is for.
export const instant = false;

/** Cards in the featured carousel. Three fits a thumb's worth of swipes. */
const FEATURED_COUNT = 3;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  // The clock is request-time, never prerendered: see lib/clock.ts.
  await connection();
  const now = requestClock();

  const { c } = await searchParams;
  // The URL wins; otherwise the remembered choice, so Markets opens on the same set from
  // any screen instead of resetting to ALL.
  const jar = await cookies();
  const requested = c ?? jar.get("asimov_category")?.value;
  const active: CategoryKey = CATEGORIES.some((x) => x.key === requested)
    ? (requested as CategoryKey)
    : "all";

  let page: FeedPage = { events: [], hasNext: false, start: 0 };
  let failed = false;
  try {
    page = await getFeedPage({ category: active });
  } catch {
    failed = true;
  }
  const events = page.events;

  // One carousel above the list, the same rows below it: whatever is featured is not
  // repeated immediately beneath itself.
  const featured = pickTop(events, FEATURED_COUNT);
  const featuredIds = new Set(featured.map((e) => e.eventId));
  const rest = events.filter((e) => !featuredIds.has(e.eventId));

  return (
    <div>
      <header className="sticky top-0 z-30 bg-canvas/95 pt-[calc(env(safe-area-inset-top)+10px)] backdrop-blur">
        {/* The masthead is the mark. The name lives in the title, the dock and the card. */}
        <div className="flex items-center justify-between gap-3 px-4 pb-2.5">
          <Link href="/" aria-label="Asimov, home">
            <AsimovMark className="h-11 w-11 text-ink" />
          </Link>
          <div className="flex items-center gap-2">
            <SearchSheet />
            <CategoryFilter active={active} />
          </div>
          <h1 className="sr-only">Asimov</h1>
        </div>
        <div className="ticks h-px w-full opacity-70" />
      </header>

      {failed ? (
        <p className="mx-4 mt-6 border border-line bg-surface p-4 text-[13px] leading-relaxed text-muted">
          Jupiter&rsquo;s prediction feed did not answer. The API is in beta and this screen is
          live data only, so nothing is cached to show. Pull to refresh in a moment.
        </p>
      ) : events.length === 0 ? (
        <p className="label mx-4 mt-6 text-dim">No open markets in this category</p>
      ) : (
        <>
          <div className="px-4">
            <FollowingCard events={events} />
          </div>
          <div className="px-4">
            <FeaturedCarousel events={featured} />
          </div>
          {/* keyed by category: a new filter starts a fresh list rather than
              patching state in an effect */}
          <Feed
            key={active}
            initial={rest}
            hasNext={page.hasNext}
            nextStart={page.events.length}
            active={active}
            now={now}
          />
        </>
      )}
    </div>
  );
}

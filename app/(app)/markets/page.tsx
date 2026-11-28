import Link from "next/link";
import type { Metadata } from "next";
import { CategoryFilter } from "@/components/CategoryFilter";
import { SearchSheet } from "@/components/SearchSheet";
import { NotificationsSheet } from "@/components/NotificationsSheet";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { closesAt, pickFeatured } from "@/lib/featured";
import { StatusStrip } from "@/components/StatusStrip";
import { FollowingCard } from "@/components/FollowingCard";
import { MarketRow } from "@/components/MarketRow";
import { Pager } from "@/components/Pager";
import { AsimovMark } from "@/components/AsimovMark";
import { requestClock } from "@/lib/clock";
import {
  CATEGORIES,
  FEED_PAGE,
  LENSES,
  getFeedPage,
  type CategoryKey,
  type FeedPage,
  type LensKey,
} from "@/lib/jup";
import { connection } from "next/server";
import { cookies } from "next/headers";

// Live prices: render with data instead of a shell, which is what this surface is for.
export const instant = false;

export const metadata: Metadata = {
  title: "Markets · Asimov",
  description: "Every open prediction market on Solana, priced in real time.",
};

/**
 * Cards in the featured carousel. Ten is a feed's worth of signal rather than a billboard: the
 * gates in `lib/featured.ts` decide which events earn one, and this decides how many of them the
 * carousel will hold.
 */
const FEATURED_COUNT = 10;
/** A page number that is not a number, or is absurd, is not what the reader asked for. */
const MAX_PAGE = 200;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; page?: string; f?: string }>;
}) {
  // The clock is request-time, never prerendered: see lib/clock.ts.
  await connection();
  const now = requestClock();

  const { c, page: rawPage, f } = await searchParams;
  // The URL wins; otherwise the remembered choice, so Markets opens on the same set from
  // any screen instead of resetting to ALL.
  const jar = await cookies();
  const requested = c ?? jar.get("asimov_category")?.value;
  const active: CategoryKey = CATEGORIES.some((x) => x.key === requested)
    ? (requested as CategoryKey)
    : "all";

  // Same rule as the category: the URL wins, then the remembered choice.
  const requestedLens = f ?? jar.get("asimov_lens")?.value;
  const lens: LensKey = LENSES.some((l) => l.key === requestedLens)
    ? (requestedLens as LensKey)
    : "trending";

  const parsed = Number(rawPage);
  const page = Number.isFinite(parsed) && parsed >= 1 ? Math.min(Math.floor(parsed), MAX_PAGE) : 1;
  const start = (page - 1) * FEED_PAGE;

  let feed: FeedPage = { events: [], hasNext: false, start };
  let failed = false;
  try {
    feed = await getFeedPage({ category: active, start, lens });
  } catch {
    failed = true;
  }
  const events = feed.events;

  // The carousel and the following card sit above the first page only: on page three the
  // reader asked for page three, not for the top of the feed again.
  const firstPage = page === 1;
  const featured = firstPage ? pickFeatured(events, FEATURED_COUNT, now) : [];
  const featuredIds = new Set(featured.map((e) => e.eventId));
  const rows = events.filter((e) => !featuredIds.has(e.eventId));

  // What the strip counts: the events on this page that resolve inside a day. Only the loaded page
  // is counted, which is why the strip says nothing about the board as a whole.
  const closingSoon = events.filter((e) => {
    const close = closesAt(e);
    return close !== null && close > now && close <= now + 86_400_000;
  }).length;

  return (
    <div>
      <header className="sticky top-0 z-30 bg-canvas/95 pt-[calc(env(safe-area-inset-top)+6px)] backdrop-blur">
        <StatusStrip live={!failed} closingSoon={closingSoon} />
        {/* The masthead is the mark. The name lives in the title, the dock and the card. */}
        <div className="flex items-center justify-between gap-3 px-4 pb-2.5">
          <Link href="/" aria-label="Asimov, home">
            <AsimovMark className="h-11 w-11 text-ink" />
          </Link>
          <div className="flex items-center gap-2">
            {/* Three controls, one height, one gap, all matching the mark's 44px. */}
            <NotificationsSheet />
            <SearchSheet />
            <CategoryFilter active={active} lens={lens} />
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
        <div className="mx-4 mt-6 border border-line bg-surface p-4">
          <p className="label text-dim">
            {page > 1 ? "There is nothing this deep in the feed" : "No open markets in this category"}
          </p>
          {page > 1 ? (
            <Link href={active === "all" && lens === "trending" ? "/markets" : `/markets?c=${active}&f=${lens}`} className="btn btn-xs btn-quiet text-signal">
              Back to page 1
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          {firstPage ? (
            <>
              <div className="px-4">
                <FollowingCard events={events} />
              </div>
              <div className="px-4">
                <FeaturedCarousel events={featured} />
              </div>
            </>
          ) : null}

          <ul>
            {rows.map((event, i) => (
              <li key={event.eventId}>
                <MarketRow event={event} index={i} now={now} lens={lens} />
              </li>
            ))}
          </ul>

          <Pager page={page} hasNext={feed.hasNext} active={active} lens={lens} />
        </>
      )}
    </div>
  );
}

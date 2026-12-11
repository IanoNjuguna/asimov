import Link from "next/link";
import type { Metadata } from "next";
import { CategoryFilter } from "@/components/CategoryFilter";
import { CategoryTabs } from "@/components/CategoryTabs";
import { SearchSheet } from "@/components/SearchSheet";
import { NotificationsSheet } from "@/components/NotificationsSheet";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";
import { FeedPrimer } from "@/components/FeedPrimer";
import { TourButton } from "@/components/TourButton";
import { Masthead } from "@/components/Masthead";
import { closesAt, pickFeatured } from "@/lib/featured";
import { StatusStrip } from "@/components/StatusStrip";
import { FollowingCard } from "@/components/FollowingCard";
import { MarketRow } from "@/components/MarketRow";
import { Pager } from "@/components/Pager";
import { requestClock } from "@/lib/clock";
import { deltaCents, getRefs24h, maybeSnapshot, showsDelta, snapshotsFrom } from "@/lib/snapshots";
import {
  CATEGORIES,
  FEED_PAGE,
  LENSES,
  getFeedPage,
  type CategoryKey,
  type FeedPage,
  type LensKey,
} from "@/lib/feed";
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
  searchParams: Promise<{ c?: string; page?: string; f?: string; closing?: string }>;
}) {
  // The clock is request-time, never prerendered: see lib/clock.ts.
  await connection();
  const now = requestClock();

  const { c, page: rawPage, f, closing: rawClosing } = await searchParams;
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
  const loaded = feed.events;

  // What resolves inside a day, over the loaded page. The venue publishes no closing-soon filter,
  // so this is computed here rather than asked for upstream.
  const closingSoon = loaded.filter((e) => {
    const close = closesAt(e);
    return close !== null && close > now && close <= now + 86_400_000;
  });

  // The strip's control: the same view with the filter on, or off, keeping the reader's category
  // and lens so the chip never silently resets them.
  const hrefFor = (options: { closing?: boolean; page?: number } = {}) => {
    const params = new URLSearchParams();
    if (active !== "all") params.set("c", active);
    if (lens !== "trending") params.set("f", lens);
    if (options.closing) params.set("closing", "1");
    if (options.page && options.page > 1) params.set("page", String(options.page));
    const qs = params.toString();
    return qs ? `/markets?${qs}` : "/markets";
  };

  // Closing in 24h is a filter over this page, not a venue lens, so pages do not compose with it.
  const closing = rawClosing === "1";
  const events = closing ? closingSoon : loaded;

  /**
   * The 24h reference, and the snapshot that keeps it existing tomorrow.
   *
   * Both are best-effort by construction: no database, or a database that will not answer, leaves
   * the maps empty and every row prints no delta at all. The write is rate-limited inside
   * `maybeSnapshot`, so fifty renders out of sixty cost nothing.
   */
  const marketIds = events.flatMap((e) => e.markets.map((m) => m.marketId));
  await maybeSnapshot(snapshotsFrom(events));
  const refs = await getRefs24h(marketIds);
  // A plain object, not a Map: this crosses into a client component, and React can only serialize
  // what a client can read back. A Map arrives as nothing at all.
  const deltas: Record<string, number> = {};
  for (const event of events) {
    for (const market of event.markets) {
      const ref = refs.get(market.marketId);
      if (ref === undefined) continue;
      const delta = deltaCents(market.pricing.buyYesPriceUsd, ref);
      if (showsDelta(delta)) deltas[market.marketId] = delta;
    }
  }

  // The carousel and the following card sit above the first page only: on page three the
  // reader asked for page three, not for the top of the feed again.
  const firstPage = page === 1;
  // No carousel under the closing filter: the reader asked for a list of five, and a slideshow of
  // the same five below a chip would only repeat them.
  const featured = firstPage && !closing ? pickFeatured(events, FEATURED_COUNT, now) : [];
  const featuredIds = new Set(featured.map((e) => e.eventId));
  const rows = events.filter((e) => !featuredIds.has(e.eventId));

  return (
    <div>
      <header className="sticky top-0 z-30 bg-canvas/95 pt-[calc(env(safe-area-inset-top)+6px)] backdrop-blur">
        <StatusStrip
          live={!failed}
          closingSoon={closingSoon.length}
          closing={closing}
          closingHref={hrefFor({ closing: true })}
          allHref={hrefFor()}
        />
        {/* The masthead is the mark. The name lives in the title, the dock and the card. */}
        <Masthead
          actions={
            <>
              <TourButton />
              <NotificationsSheet />
              <SearchSheet />
              <CategoryFilter active={active} lens={lens} />
            </>
          }
        />
        <CategoryTabs active={active} lens={lens} />
        <h1 className="sr-only">Asimov</h1>
      </header>

      {/* First visit only, and only where the feed actually starts: the sentence is about the
          numbers below it, so it has no business on page three or under a filter. */}
      {firstPage && !closing && !failed ? <FeedPrimer /> : null}

      {failed ? (
        <p className="mx-4 mt-6 rounded-md border border-line bg-surface p-4 text-[13px] leading-relaxed text-muted">
          Jupiter&rsquo;s prediction feed did not answer. The API is in beta and this screen is
          live data only, so nothing is cached to show. Pull to refresh in a moment.
        </p>
      ) : events.length === 0 ? (
        <div className="mx-4 mt-6 rounded-md border border-line bg-surface p-4">
          <p className="label text-dim">
            {closing
              ? "Nothing here closes in the next 24 hours"
              : page > 1
                ? "There is nothing this deep in the feed"
                : "No open markets in this category"}
          </p>
          {page > 1 ? (
            <Link href={active === "all" && lens === "trending" ? "/markets" : `/markets?c=${active}&f=${lens}`} className="btn btn-xs btn-quiet text-ink">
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
                <MarketRow event={event} index={i} now={now} lens={lens} deltas={deltas} />
              </li>
            ))}
          </ul>

          {closing ? null : (
            <Pager page={page} hasNext={feed.hasNext} active={active} lens={lens} />
          )}
        </>
      )}
    </div>
  );
}

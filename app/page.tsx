import { CategoryChips } from "@/components/CategoryChips";
import { MarketRow } from "@/components/MarketRow";
import { Mark } from "@/components/Mark";
import { CATEGORIES, getFeed, type CategoryKey } from "@/lib/jup";
import { requestClock } from "@/lib/clock";
import { connection } from "next/server";

// Live prices: render with data instead of a shell, which is what this surface is for.
export const instant = false;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  // Clock reads are request-time only: reading Date.now() inside a prerender is rejected by
  // cacheComponents, and a prerendered "closes 3h" is wrong by the time anyone sees it.
  await connection();
  const now = requestClock();
  const active: CategoryKey = CATEGORIES.some((x) => x.key === c)
    ? (c as CategoryKey)
    : "all";

  let events = [] as Awaited<ReturnType<typeof getFeed>>;
  let failed = false;
  try {
    events = await getFeed(active);
  } catch {
    failed = true;
  }

  return (
    <div>
      <header className="sticky top-0 z-30 bg-canvas/95 pt-[calc(env(safe-area-inset-top)+14px)] backdrop-blur">
        <div className="flex items-end justify-between px-4 pb-3">
          <div className="flex items-end gap-2.5">
            <Mark className="mb-[2px] h-[18px] w-[21px] shrink-0" />
            <div>
              <h1 className="text-[20px] font-extrabold leading-none tracking-[-0.02em]">
                Asimov
              </h1>
              <p className="label mt-[5px] text-dim">Prediction office</p>
            </div>
          </div>
          <p className="label text-right leading-[1.5] text-dim">
            Solana
            <br />
            mainnet ✳
          </p>
        </div>
        <CategoryChips active={active} />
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
        <ul>
          {events.map((e) => (
            <li key={e.eventId}>
              <MarketRow event={e} now={now} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

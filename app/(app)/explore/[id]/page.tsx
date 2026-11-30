import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "@/components/icons/ArrowLeft";
import { closesIn } from "@/lib/format";
import { getMarketDetail, isConfigured } from "@/lib/panta";
import { connection } from "next/server";

export const metadata = { title: "Market" };

// Live read: the partner answers per market, and the build has no key to ask with.
export const instant = false;

/**
 * One market from the other catalogue.
 *
 * Explore lists it, and until this screen existed there was nothing behind the row: a catalogue you
 * cannot open is a catalogue you cannot check. The wording, the description and the resolution rule
 * only exist on Panta's detail read, which is why the row is not the screen.
 *
 * Trading is deliberately absent. This deployment's trading path is the venue's feed, built and
 * filled by keepers; a market in the registry has no such route here, and a button that cannot
 * complete is worse than a sentence that says so.
 */
export default async function CatalogMarket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  if (!isConfigured()) notFound();

  let market;
  try {
    market = await getMarketDetail(id);
  } catch {
    notFound();
  }

  const closes = market.endTime === null ? null : closesIn(new Date(market.endTime * 1000).toISOString());
  const heading = market.title || `Untitled ${market.category || "catalogue"} market`;

  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
      <Link
        href="/explore"
        className="inline-flex items-center gap-1.5 py-2 text-[12px] text-dim transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Explore
      </Link>

      {market.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={market.imageUrl}
          alt=""
          className="mt-2 aspect-[16/9] w-full rounded-[4px] border border-line object-cover"
        />
      ) : null}

      <p className="label mt-4 text-dim">
        {[market.category, closes ? `closes ${closes}` : null].filter(Boolean).join(" · ")}
      </p>
      <h1 className="mt-1.5 text-[22px] font-semibold leading-tight tracking-tight text-ink">
        {heading}
      </h1>

      {market.description ? (
        <p className="mt-3 text-[13px] leading-relaxed text-muted">{market.description}</p>
      ) : null}

      {market.resolutionRule ? (
        <section className="mt-5 border-t border-line pt-3">
          <p className="label text-dim">How it resolves</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{market.resolutionRule}</p>
        </section>
      ) : null}

      {market.sourcesOfTruth.length ? (
        <section className="mt-4 border-t border-line pt-3">
          <p className="label text-dim">Where the answer comes from</p>
          <ul className="mt-1.5 space-y-1">
            {market.sourcesOfTruth.map((source) => (
              <li key={source} className="break-words text-[12px] leading-relaxed text-dim">
                {source}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="mt-5 border-t border-line pt-3 text-[12px] leading-relaxed text-dim">
        This market lives in the other catalogue, so it is not one you can trade here. The feed is
        where the venue prices contracts and where orders fill.
      </p>

      <Link
        href="/markets"
        className="btn btn-sm btn-secondary mt-4 w-full"
      >
        Markets you can trade
      </Link>
    </div>
  );
}

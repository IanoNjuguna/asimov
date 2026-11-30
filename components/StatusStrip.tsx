import Link from "next/link";

/**
 * The one row above the masthead, and it is not a status bar.
 *
 * Three states, in the order the reader needs them:
 *
 *   1. The feed did not answer. One word and nothing else, because everything below this row is
 *      already saying the same thing.
 *   2. The reader asked for what is about to resolve. The row says how many, and offers the way
 *      back to everything.
 *   3. The feed answered and the reader is looking at everything. Then the row is a control rather
 *      than a label: "5 closing in 24h", and tapping it shows exactly those five.
 *
 * With nothing to say it renders nothing. A "live" label that is true every time you look is
 * decoration, and it was the loudest element in the header; it now appears only when the feed is
 * down, which is the moment it means something.
 *
 * In ink, not in the spot colour. This row was the largest orange mass on the feed, which put the
 * loudest colour on a fact about the page rather than on a probability. The spot ink now means the
 * price and the pressed thing, nothing else.
 *
 * Server-rendered: every value here is a fact about the page, so none of it needs to arrive after
 * the first paint.
 */
export function StatusStrip({
  live,
  closingSoon,
  closing,
  closingHref,
  allHref,
}: {
  live: boolean;
  closingSoon: number;
  closing: boolean;
  closingHref: string;
  allHref: string;
}) {
  if (!live) {
    return (
      <div className="flex items-center px-4 pb-1.5">
        <span className="label text-muted">Feed down</span>
      </div>
    );
  }

  if (closing) {
    return (
      <div className="flex items-center justify-between gap-3 px-4 pb-1.5">
        <span className="label text-ink">
          <span className="tnum font-mono">{closingSoon}</span> closing in 24h
        </span>
        <Link href={allHref} className="label text-ink underline decoration-line underline-offset-4 active:opacity-70">
          Show all
        </Link>
      </div>
    );
  }

  if (closingSoon === 0) return null;

  return (
    <Link
      href={closingHref}
      className="row-press flex min-h-[36px] items-center justify-between gap-3 px-4 pb-1"
    >
      <span className="label text-ink">
        <span className="tnum font-mono">{closingSoon}</span> closing in 24h
      </span>
      <span aria-hidden className="label text-muted">
        →
      </span>
    </Link>
  );
}

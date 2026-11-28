import Link from "next/link";
import type { CategoryKey, LensKey } from "@/lib/jup";

/**
 * The feed's own path. These links used to be built from "/", which is the landing page
 * now, so every page number and arrow on the feed would have sent the reader back to the
 * front door.
 */
const FEED_PATH = "/markets";

/**
 * Pages, not an endless list. Jupiter reports hasNext rather than a total, so the pager
 * offers the pages it knows exist and stops growing at the last one instead of inventing
 * a count it cannot back up.
 */
export function Pager({
  page,
  hasNext,
  active,
  lens,
}: {
  page: number;
  hasNext: boolean;
  active: CategoryKey;
  lens: LensKey;
}) {
  const last = page + (hasNext ? 1 : 0);
  const from = Math.max(1, Math.min(page - 2, last - 4));

  const numbers: number[] = [];
  for (let p = from; p <= last; p += 1) numbers.push(p);

  const href = (p: number) => {
    const params = new URLSearchParams();
    if (active !== "all") params.set("c", active);
    if (lens !== "trending") params.set("f", lens);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `${FEED_PATH}?${qs}` : FEED_PATH;
  };

  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-1 px-4 py-6">
      <Step disabled={page <= 1} href={href(page - 1)} label="Previous page">
        ‹
      </Step>

      {from > 1 ? (
        <>
          <Number p={1} href={href(1)} current={false} />
          <span className="label px-1 text-dim">…</span>
        </>
      ) : null}

      {numbers.map((p) => (
        <Number key={p} p={p} href={href(p)} current={p === page} />
      ))}

      <Step disabled={!hasNext} href={href(page + 1)} label="Next page">
        ›
      </Step>
    </nav>
  );
}

function Number({ p, href, current }: { p: number; href: string; current: boolean }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={[
        "tnum flex h-9 min-w-9 items-center justify-center px-2 font-mono text-[12px]",
        current ? "plate" : "border border-line text-muted active:bg-surface",
      ].join(" ")}
    >
      {p}
    </Link>
  );
}

function Step({
  disabled,
  href,
  label,
  children,
}: {
  disabled: boolean;
  href: string;
  label: string;
  children: React.ReactNode;
}) {
  const className = "flex h-9 w-9 items-center justify-center border border-line text-[15px] leading-none";
  if (disabled) {
    return (
      <span aria-hidden className={`${className} border-line/50 text-line`}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} className={`${className} text-ink active:bg-surface`}>
      {children}
    </Link>
  );
}

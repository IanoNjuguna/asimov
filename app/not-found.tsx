import Link from "next/link";
import { AsimovMark } from "@/components/AsimovMark";

// The default Next 404 is a white page in a system font, which reads as broken next to
// this surface.
export default function NotFound() {
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <AsimovMark className="mt-2 h-20 w-20 text-dim" />
      <p className="label mt-4 text-dim">404</p>
      <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-tight text-ink">
        This page is not here
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        The link may be out of date. A market that has resolved also drops out of the feed, since
        the venue only carries what it still prices.
      </p>
      <Link
        href="/markets"
        className="btn btn-primary mt-5"
      >
        Back to markets
      </Link>
    </div>
  );
}

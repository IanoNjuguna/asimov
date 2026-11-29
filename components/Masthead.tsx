import Link from "next/link";
import type { ReactNode } from "react";
import { AsimovMark } from "@/components/AsimovMark";

/**
 * One header for every app screen, because a bar that exists on Markets and nowhere else is a
 * bar the reader has to re-learn three times.
 *
 * The mark is the way home and the title names where you are. Controls arrive as children, so
 * each screen passes only what it can actually do: the feed has search and a lens, the board has
 * nothing but help, and every screen has the question mark.
 *
 * 36px mark beside a title rather than 44: with a word next to it, the mark is a way back, not the
 * masthead itself. Markets passes no title and gets the larger mark.
 */
export function Masthead({ title, actions }: { title?: string; actions?: ReactNode }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+8px)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href="/markets" aria-label="Asimov, markets">
            <AsimovMark className={title ? "h-9 w-9 text-ink" : "h-11 w-11 text-ink"} />
          </Link>
          {title ? (
            <span className="truncate text-[15px] font-semibold tracking-tight text-ink">{title}</span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </div>
      <div className="ticks h-px w-full opacity-70" />
    </>
  );
}

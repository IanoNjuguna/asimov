import type { Metadata } from "next";
import { AsimovMark } from "@/components/AsimovMark";
import { Install } from "@/components/landing/Install";

/**
 * The front door. One page, no data behind it: it must open instantly on the phone
 * of someone who has never heard of this, which also means it makes no call to
 * Jupiter.
 *
 * The name in the chrome, the heading, the three doors, the mark, the copyright. No
 * subtitle, no ledger, no footer copy beyond the year. Everything in that list was
 * cut by hand, so do not reintroduce it as "helpful" copy.
 *
 * The mark is the product shot, and it is second in the source on purpose: a phone
 * reads name, words, doors, mark, copyright, top to bottom. On a wide screen the same
 * order puts it in the right column, which is where it was already.
 */

export const metadata: Metadata = {
  title: "asimov · trade every headline",
  description:
    "Live prediction markets on Solana, priced in real time. Read the odds, take a side, settle in USDC. Five dollars minimum, no custody.",
};

/**
 * The copyright year, read once when this module is first evaluated. That is build
 * time for a prerendered route, which is the year the page ships in; calling
 * `new Date()` inside the component instead makes Next refuse to prerender the route
 * at all ("unstable value while prerendering").
 */
const YEAR = new Date().getFullYear();

export default function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[960px] items-center px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-5">
        <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">asimov</span>
      </header>

      {/* One centred block on a phone: words, doors, then the mark, with the air split
          above and below rather than dumped in one hole. From `lg` the same two blocks
          become columns and sit on one optical line. */}
      <section className="mx-auto grid w-full max-w-[960px] flex-1 content-center items-center gap-10 px-5 pt-6 pb-8 lg:grid-cols-[1fr_420px] lg:gap-16 lg:pt-8">
        <div>
          <h1 className="text-balance text-[clamp(34px,7vw,58px)] font-semibold leading-[0.97] tracking-[-0.035em] text-ink">
            Trade every headline.
          </h1>

          <div className="mt-8">
            <Install />
          </div>

          <p className="mt-5 flex items-baseline gap-2.5">
            <span className="label text-muted">Minimum order</span>
            <span className="tnum font-mono text-[11px] text-ink">5 USD</span>
          </p>
        </div>

        <div className="lg:justify-self-end">
          <AsimovMark
            tight
            className="w-[62vw] max-w-[280px] text-ink sm:w-[360px] sm:max-w-none lg:w-[420px]"
          />
        </div>
      </section>

      <footer className="mx-auto w-full max-w-[960px] px-5 pb-[calc(22px+env(safe-area-inset-bottom))]">
        <p className="text-[11px] text-muted">© {YEAR} asimov</p>
      </footer>
    </div>
  );
}

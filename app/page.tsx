import type { Metadata } from "next";
import Link from "next/link";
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
 * Three flat fields carry the identity, because a page with no data has nothing else to
 * show: coral behind the headline, teal behind the mark, cream for the one strip that
 * states a fact. Hard edges, no radius, no gradient, the way a 1970s cover is printed.
 * The rule under the masthead is 2px on purpose: a hairline of a saturated hue reads as a
 * rendering artefact.
 *
 * The mark is the product shot, and it is second in the source on purpose: a phone
 * reads name, words, doors, mark, copyright, top to bottom. On a wide screen the same
 * order puts it in the right column, which is where it was already.
 */

export const metadata: Metadata = {
  title: "asimov · trade headlines",
  description:
    "Live prediction markets on Solana. The odds on today's headlines, priced in real time and settled in USDC, from 5 dollars.",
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
      <header className="mx-auto flex w-full max-w-[960px] items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-4">
        <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">asimov</span>
        {/* The sign-in lives here as a link, not as the wallet button: this page must open
            without loading the wallet stack or the CDP chunks. It lands on the app with the
            picker already open, so the tap means what it says. */}
        <Link
          href="/portfolio?signin=1"
          className="btn btn-sm btn-primary"
        >
          Sign in
        </Link>
      </header>

      {/* Full bleed: the rule crosses the page, the content does not. */}
      <div className="h-[2px] w-full bg-field" />

      {/* One centred block on a phone: words, doors, then the mark, with the air split
          above and below rather than dumped in one hole. From `lg` the same two blocks
          become columns and sit on one optical line. */}
      <section className="mx-auto grid w-full max-w-[960px] flex-1 content-start items-center gap-10 px-5 pt-8 pb-8 lg:content-center lg:grid-cols-[1fr_420px] lg:gap-16 lg:pt-10">
        <div>
          {/* The headline sits on the field, in canvas ink. Cream on coral is 2.95:1 and would
              fail, so the inversion runs the other way. No kicker, no subtitle: the authors cut
              both by hand and the field states the product on its own. */}
          <h1 className="rounded-md bg-field p-5 text-balance text-[clamp(34px,7vw,58px)] font-semibold leading-[0.97] tracking-[-0.035em] text-canvas">
            Trade headlines.
          </h1>

          <div className="mt-8">
            <Install />
          </div>

          {/* The one strip that states a fact. A rule, not a plate: cream belongs to the action
              above it, and two identical slabs would hide which one you press. */}
          <p className="mt-5 flex items-baseline gap-2.5 border-t-2 border-field-alt pt-3">
            <span className="label text-muted">Minimum order</span>
            <span className="tnum font-mono text-[11px] text-ink">5 USDC</span>
          </p>
        </div>

        {/* The mark centres in its field. Left-aligned inside a fixed padding it left half the
            teal empty, which read as a mistake rather than as a margin. */}
        <div className="flex justify-center lg:justify-self-end">
          <div className="flex w-full items-center justify-center rounded-md bg-field-alt p-6 sm:p-8 lg:p-10">
            {/* Cream on the teal, not canvas: the mark is a positive shape with cut-outs, and
                inverting it to the ground colour turns it into a blob. */}
            <AsimovMark tight className="w-full max-w-[260px] text-ink sm:max-w-[300px] lg:max-w-[320px]" />
          </div>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-[960px] px-5 pb-[calc(22px+env(safe-area-inset-bottom))]">
        <p className="text-[11px] text-muted">© {YEAR} asimov</p>
      </footer>
    </div>
  );
}

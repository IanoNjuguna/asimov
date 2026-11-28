import type { Metadata } from "next";
import { AsimovMark } from "@/components/AsimovMark";
import { Install } from "@/components/landing/Install";

/**
 * The front door. One page, no data behind it: it must open instantly on the phone
 * of someone who has never heard of this, which also means it makes no call to
 * Jupiter.
 *
 * Four things: the mark in the chrome, the mark at display size, one heading, the
 * three doors. No subtitle, no ledger, no footer copy. Everything in that list was
 * cut by hand, so do not reintroduce it as "helpful" copy.
 *
 * The display mark is the product shot. It replaced a drawn market card, which was a
 * div-built fake screenshot by another name; the real mark, drawn to its own edge
 * with no frame or plate behind it, is the honest version of the same idea.
 */

export const metadata: Metadata = {
  title: "asimov · trade every headline",
  description:
    "Live prediction markets on Solana, priced in real time. Read the odds, take a side, settle in USDC. Five dollars minimum, no custody.",
};

export default function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[960px] items-center px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-5">
        <span className="flex items-center gap-2.5">
          <AsimovMark className="h-7 w-7 text-ink" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">asimov</span>
        </span>
      </header>

      {/* Mark first in the source so a phone gets it above the heading, and last on a
          wide screen so the words keep the header's left edge. */}
      <section className="mx-auto grid w-full max-w-[960px] flex-1 content-center items-center gap-10 px-5 pt-8 pb-[calc(28px+env(safe-area-inset-bottom))] lg:grid-cols-[1fr_420px] lg:gap-16">
        <div className="lg:order-last lg:justify-self-end">
          <AsimovMark
            tight
            className="w-[76vw] max-w-[320px] text-ink sm:w-[360px] sm:max-w-none lg:w-[420px]"
          />
        </div>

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
      </section>
    </div>
  );
}

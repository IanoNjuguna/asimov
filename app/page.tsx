import type { Metadata } from "next";
import { AsimovMark } from "@/components/AsimovMark";
import { Install } from "@/components/landing/Install";
import { PhoneCard } from "@/components/landing/PhoneCard";

/**
 * The front door. One page, no data behind it: it must open instantly on the phone
 * of someone who has never heard of this, which also means it makes no call to
 * Jupiter.
 *
 * Deliberately wordless. The mark says the name, the card says the product, the
 * three doors say what to do. No headline, no feature ledger, no footer copy: every
 * one of those was cut by hand from this layout, so do not reintroduce them as
 * "helpful" copy. The <h1> stays in the document unrendered, so the page still has
 * one for a reader or a crawler that asks for it.
 */

export const metadata: Metadata = {
  title: "Asimov — a price is a probability",
  description:
    "Live prediction markets on Solana, priced in real time. Read the odds, take a side, settle in USDC. Five dollars minimum, no custody.",
};

export default function Landing() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[880px] items-center px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-3.5">
        <span className="flex items-center gap-2.5">
          <AsimovMark className="h-7 w-7 text-ink" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Asimov</span>
        </span>
      </header>

      <div className="ticks mx-auto h-px w-full max-w-[880px] opacity-60" />

      <h1 className="sr-only">Asimov, prediction markets on Solana. A price is a probability.</h1>

      {/* Card first in the source so a phone gets the product above the thumb, and
          the doors last so the loudest one lands where the thumb already is. The two
          columns are one width apart, not a wide grid: with no paragraph between them
          a 1fr column would leave a hole where the copy used to be. */}
      <section className="mx-auto grid w-full max-w-[880px] flex-1 content-center items-center gap-8 px-5 pt-6 pb-[calc(24px+env(safe-area-inset-bottom))] lg:grid-cols-[minmax(0,420px)_332px] lg:gap-14 lg:pt-8 lg:pb-8">
        <div className="lg:order-last">
          <PhoneCard />
        </div>
        <div>
          <Install />
        </div>
      </section>
    </div>
  );
}

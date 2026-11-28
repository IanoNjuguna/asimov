import type { Metadata } from "next";
import Link from "next/link";
import { AsimovMark } from "@/components/AsimovMark";
import { Install } from "@/components/landing/Install";
import { PhoneCard } from "@/components/landing/PhoneCard";

/**
 * The front door. One page, no data behind it: it must open instantly on the phone
 * of someone who has never heard of this, which also means it makes no call to
 * Jupiter. Everything here is type, rules and one drawn market card.
 *
 * Shape borrowed from Partiful's hero, which is the only reference in the set that
 * puts copy, a single loud action and two quiet platform buttons in one screen
 * without a photograph to lean on: dark ground, copy left, product right, and the
 * hierarchy collapsing into a single column on a phone.
 */

export const metadata: Metadata = {
  title: "Asimov — a price is a probability",
  description:
    "Live prediction markets on Solana, priced in real time. Read the odds, take a side, settle in USDC. Five dollars minimum, no custody.",
};

/** Every claim below is a fact about the venue, not a promise. Keep it that way. */
const LEDGER = [
  { term: "Minimum order", detail: "Five dollars, one side of one market." },
  { term: "Settlement", detail: "USDC on Solana. Jupiter's keepers fill the order." },
  { term: "Custody", detail: "None. Your wallet signs every trade, this app holds nothing." },
];

export default function Landing() {
  return (
    <div className="min-h-dvh overflow-x-hidden">
      <header className="mx-auto flex w-full max-w-[960px] items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-3.5">
        <span className="flex items-center gap-2.5">
          <AsimovMark className="h-7 w-7 text-ink" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Asimov</span>
        </span>
        <Link href="/markets" className="label text-dim transition-colors hover:text-ink">
          Markets
        </Link>
      </header>

      <div className="ticks mx-auto h-px w-full max-w-[960px] opacity-60" />

      <section className="mx-auto grid w-full max-w-[960px] items-center gap-9 px-5 pt-9 pb-2 lg:grid-cols-[1fr_340px] lg:gap-12 md:pt-12">
        <div>
          <p className="label text-signal">Prediction markets · Solana</p>

          <h1 className="mt-3.5 text-[clamp(34px,7.6vw,58px)] font-semibold leading-[0.97] tracking-[-0.035em] text-ink">
            A price is
            <br />
            a probability.
          </h1>

          <p className="mt-4 max-w-[46ch] text-[15px] leading-[1.55] text-muted">
            Every open market on Solana, priced as odds you can read one-handed. Five dollars to
            take a side, USDC when it settles.
          </p>

          <Install />
        </div>

        {/* The drawn product. Hidden on the narrowest screens so the three doors sit
            above the fold; it returns as soon as there is room beside them. */}
        <div className="hidden lg:block">
          <PhoneCard />
        </div>
      </section>

      <section className="mx-auto mt-10 w-full max-w-[960px] px-5 md:mt-12">
        <div className="ticks h-px w-full opacity-60" />
        <dl className="grid md:grid-cols-3">
          {LEDGER.map(({ term, detail }) => (
            <div
              key={term}
              className="border-b border-line py-4 md:border-b-0 md:border-r md:py-5 md:pr-5 md:last:border-r-0 md:[&:not(:first-child)]:pl-5"
            >
              <dt className="label text-dim">{term}</dt>
              <dd className="mt-2 max-w-[32ch] text-[13px] leading-[1.5] text-ink">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="mx-auto mt-8 w-full max-w-[960px] px-5 pb-[calc(26px+env(safe-area-inset-bottom))] md:mt-10">
        <p className="max-w-[62ch] text-[11px] leading-[1.6] text-dim">
          Markets are Polymarket&rsquo;s, aggregated onto Solana by Jupiter. Asimov signs nothing on
          your behalf and holds no funds. Trading is blocked by the venue for the United States and
          South Korea.
        </p>
        <p className="label mt-3.5 text-[8px] text-dim">
          Asimov · Dev3pack Global Hackathon · Nairobi
        </p>
      </footer>
    </div>
  );
}

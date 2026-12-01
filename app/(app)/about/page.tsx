import Link from "next/link";
import { Masthead } from "@/components/Masthead";

export const metadata = { title: "About" };

/**
 * What this is, and the one thing a reader must know before they try to trade: the venue refuses
 * orders from two countries, and that refusal is not a bug the app can route around.
 */
export default function About() {
  return (
    <div>
      <Masthead title="About" />
      <div className="px-4 pt-2">
        <p className="text-[15px] leading-relaxed text-ink">
          A price is a probability. Sixty-two cents on YES means the market thinks there is a 62%
          chance, and each contract pays one dollar if it is right.
        </p>

        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Asimov shows live prediction markets on Solana in a shape a phone can hold: a feed of
          questions, one tap to a side, one stake, one signature. The board ranks wallets by what
          they have moved, so a reader who does not know what to do can watch someone who does.
        </p>

        <section className="mt-5 border-t border-line pt-3">
          <p className="label text-dim">Where the trading happens</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Not here. This app holds no contracts and no keys. Orders go to Jupiter&apos;s
            prediction venue, which aggregates Polymarket markets onto Solana and settles in USDC
            from a $5 minimum. Your wallet signs, keepers fill, and the result is on chain where
            anyone can read it.
          </p>
        </section>

        <section className="mt-4 border-t border-line pt-3">
          <p className="label text-dim">Where it cannot be traded</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            The venue refuses orders from the United States and South Korea. Browsing works
            everywhere; an order placed from those countries will be rejected upstream, and the app
            can only report that back.
          </p>
        </section>

        <section className="mt-4 border-t border-line pt-3">
          <p className="label text-dim">What it is built on</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Next on Cloudflare Workers, the Jupiter prediction API for markets and fills, the
            browser&apos;s own wallet for signing, USDC on Solana mainnet. The price charts are drawn
            with TradingView&apos;s Lightweight Charts (Apache 2.0), and the price history behind
            them is Polymarket&apos;s public CLOB.
          </p>
        </section>

        <div className="mt-5 flex gap-2">
          <a
            href="https://github.com/IanoNjuguna/asimov"
            className="btn btn-sm btn-secondary flex-1"
            target="_blank"
            rel="noreferrer"
          >
            Source
          </a>
          <Link href="/markets" className="btn btn-sm btn-primary flex-1">
            Markets
          </Link>
        </div>

        {/* Three pages a stranger can land on, and the only internal links they have. A crawler
            finds them from here; a reader who arrived from a search finds the way back in. */}
        <div className="mt-6 border-t border-line pt-4">
          <p className="label text-muted">Learn</p>
          <ul className="mt-2 flex flex-col gap-1.5 text-[13px] leading-snug">
            <li>
              <Link href="/learn/what-is-a-prediction-market" className="text-ink underline decoration-line underline-offset-4">
                What is a prediction market?
              </Link>
            </li>
            <li>
              <Link href="/learn/reading-a-price-as-a-probability" className="text-ink underline decoration-line underline-offset-4">
                A price is a probability
              </Link>
            </li>
            <li>
              <Link href="/learn/prediction-markets-on-solana" className="text-ink underline decoration-line underline-offset-4">
                Prediction markets on Solana
              </Link>
            </li>
          </ul>
        </div>

        <p className="mt-5 text-[11px] leading-relaxed text-dim">
          Built for the Dev3pack Global Hackathon, 27 to 29 November 2026, in Nairobi.
        </p>
      </div>
    </div>
  );
}

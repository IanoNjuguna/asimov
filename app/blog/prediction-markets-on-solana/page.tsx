import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/BlogShell";
import { articleFor } from "@/lib/blog-schema";

const TITLE = "Prediction markets on Solana";
const DESCRIPTION =
  "Why prediction markets fit Solana: a wallet instead of an account, USDC instead of a deposit, and settlement that costs less than the trade. What Asimov does and does not do.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/blog/prediction-markets-on-solana" },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article" },
};

export default function Page() {
  return (
    <BlogShell
      kicker="Blog"
      title="Prediction markets on Solana"
      lede="The reason prediction markets belong on Solana is boring and decisive: settlement has to cost less than the trade. A two dollar position cannot pay a five dollar fee."
      article={articleFor("prediction-markets-on-solana", TITLE, DESCRIPTION)}
    >
      <div>
        <h2>Small trades need cheap settlement</h2>
        <p className="mt-2">
          The positions that make a prediction market interesting are small. A student puts in five
          dollars on a question they have an opinion about, and the point is the opinion, not the
          stake. On a chain where a transaction costs cents, that works. On one where it costs dollars,
          the fees eat the trade and the market only makes sense in four or five figures.
        </p>
      </div>

      <div>
        <h2>A wallet instead of an account</h2>
        <p className="mt-2">
          There is no sign-up, no email, no deposit, and no withdrawal queue. A Solana wallet holds
          USDC, which is the money you trade with, and it signs the order. When a market resolves, the
          same wallet is paid. Nobody in the middle holds your funds, including us.
        </p>
        <p className="mt-2">
          That is also why there is nothing to log in to. The wallet is the account, and if you lose
          the keys you lose the position, the same way you would lose cash.
        </p>
      </div>

      <div>
        <h2>What Asimov actually is</h2>
        <p className="mt-2">
          A client, not a venue. The markets come from Jupiter’s prediction market API, which
          aggregates Polymarket questions and settles them on Solana in USDC. We write no contracts,
          run no order book, and take no position against you. The smallest order is five dollars.
        </p>
        <p className="mt-2">
          What we add is the part that was missing: a phone-shaped view built for one hand. The price
          is the largest thing on the screen because the price is the point, and the trade is two taps
          away from it.
        </p>
      </div>

      <div>
        <h2>What to know before you trade</h2>
        <ul>
          <li>
            <b>It is real money.</b> USDC in a wallet, not a demo balance. A losing share pays nothing.
          </li>
          <li>
            <b>The venue has rules.</b> Orders are refused from the United States and South Korea,
            which is a restriction of the venue we route to, not of the wallet.
          </li>
          <li>
            <b>Prices can be thin.</b> A market with little volume can move on a small trade, in both
            directions.
          </li>
        </ul>
      </div>

      <div>
        <h2>Questions people ask</h2>
        <p className="mt-4">
          <b>Do I need SOL for fees?</b> Yes. Keep a little SOL in the wallet for the network fee, the
          same way you keep coins for a parking meter.
        </p>
        <p className="mt-4">
          <b>Where do the markets come from?</b> Polymarket questions, routed onto Solana by Jupiter.
          We did not write them and we do not resolve them.
        </p>
        <p className="mt-4">
          <b>Can I use it on a laptop?</b> It runs in a browser, and it was built for a phone. One
          hand, thumb reach, no hover.
        </p>
        <p className="mt-4">
          <b>What is the smallest trade?</b> Five USDC, which is the venue’s floor rather than ours.{" "}
          <Link href="/blog/reading-a-price-as-a-probability">Reading the price</Link>.
        </p>
      </div>
    </BlogShell>
  );
}

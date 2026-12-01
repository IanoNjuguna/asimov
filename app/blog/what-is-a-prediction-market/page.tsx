import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/BlogShell";
import { articleFor } from "@/lib/blog-schema";

const TITLE = "What is a prediction market?";
const DESCRIPTION =
  "A prediction market is a place to buy a share in whether something will happen, and the price of that share is the crowd’s estimate of the odds. How it works, in plain words.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/blog/what-is-a-prediction-market" },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article" },
};

export default function Page() {
  return (
    <BlogShell
      kicker="Blog"
      title="What is a prediction market?"
      lede="A prediction market is a place to buy a share in whether something will happen. The price of that share is the crowd’s estimate of the odds, in cents that read as percent."
      article={articleFor("what-is-a-prediction-market", TITLE, DESCRIPTION)}
    >
      <div>
        <h2>One share, one dollar, one question</h2>
        <p className="mt-2">
          Every market asks a question with a deadline and a yes or no answer. Will the bill pass by
          June? Will it rain in Nairobi on Saturday? Will this team make the final?
        </p>
        <p className="mt-2">
          You buy a share of <b>yes</b> or a share of <b>no</b>. A winning share pays one dollar. A
          losing share pays nothing. That is the whole settlement rule, and it is the reason a price
          is meaningful: the most anyone will pay for a share is what they think the chance is worth.
        </p>
      </div>

      <div>
        <h2>Why the price is the odds</h2>
        <p className="mt-2">
          If a share of yes costs 62 cents and pays a dollar when it happens, then buying it wins 38
          cents when it wins and loses 62 when it does not. People only take that trade when they
          think the chance is better than 62 in 100. When enough of them disagree, the price moves.
        </p>
        <p className="mt-2">
          So a market priced at 62 cents is a crowd saying <b>62%</b>. Not a poll, not a pundit, a
          crowd with money on the answer.{" "}
          <Link href="/blog/reading-a-price-as-a-probability">
            How to read the number
          </Link>
          .
        </p>
      </div>

      <div>
        <h2>Where the money comes from</h2>
        <p className="mt-2">
          From the person on the other side. Every share you buy, somebody sold. If you are right, you
          are paid by someone who was wrong. There is no house paying out of a pool, and no points.
        </p>
      </div>

      <div>
        <h2>What it is better at than a poll</h2>
        <p className="mt-2">
          A poll asks what people say. A market asks what people will risk. The second question is
          harder to answer carelessly, because being wrong costs money, and the price updates the
          moment somebody learns something the rest of the crowd has not priced yet.
        </p>
      </div>

      <div>
        <h2>Where it goes wrong</h2>
        <ul>
          <li>
            <b>Thin markets.</b> A question nobody trades can sit at a price that means nothing. Check
            the volume before you trust the number.
          </li>
          <li>
            <b>Bad questions.</b> If the wording is ambiguous, the market can resolve in a way nobody
            expected. Read the resolution rules, not just the headline.
          </li>
          <li>
            <b>Your own confidence.</b> A market price is an average of everyone’s view, not a
            promise. A 70% chance fails three times in ten.
          </li>
        </ul>
      </div>

      <div>
        <h2>How Asimov fits in</h2>
        <p className="mt-2">
          Asimov is a phone-shaped view of markets that already exist. It runs on Jupiter’s prediction
          market API, which brings Polymarket questions onto Solana and settles in USDC, and the
          smallest order is five dollars. We write no contracts and hold no funds: your wallet signs,
          your wallet is paid.
        </p>
        <p className="mt-2">
          <Link href="/blog/prediction-markets-on-solana">Why it runs on Solana</Link>
        </p>
      </div>

      <div>
        <h2>Questions people ask</h2>
        <p className="mt-4">
          <b>Do I need a wallet?</b> Yes. A Solana wallet holds the USDC you trade with, and it signs
          each order. There is no account and no deposit step.
        </p>
        <p className="mt-4">
          <b>Can I sell before the market closes?</b> Usually yes, if there is somebody on the other
          side. The price you get is whatever the market is then, not what you paid.
        </p>
        <p className="mt-4">
          <b>Is this gambling?</b> It is the same shape of risk. The difference is that a market price
          carries information, and that a share has a value you can sell before the event resolves.
        </p>
      </div>
    </BlogShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/BlogShell";
import { articleFor } from "@/lib/blog-schema";

const TITLE = "A price is a probability";
const DESCRIPTION =
  "Sixty-two cents means 62%. How to read a prediction market price as odds, what moves it, and why a small chance can still be the right trade.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/blog/reading-a-price-as-a-probability" },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article" },
};

export default function Page() {
  return (
    <BlogShell
      kicker="Blog"
      title="A price is a probability"
      lede="Sixty-two cents means 62%. That is the whole idea. The hard part is believing it when a market says something you did not expect."
      article={articleFor("reading-a-price-as-a-probability", TITLE, DESCRIPTION)}
    >
      <div>
        <h2>Cents to percent, with no arithmetic</h2>
        <p className="mt-2">
          A share pays one dollar if it happens, so its price runs from zero to a hundred cents. Read
          the number as a percentage and you have the crowd’s odds. Twenty-two cents: a 22% chance.
          Eighty-eight cents: an 88% chance.
        </p>
        <p className="mt-2">
          Yes and no always add to a hundred, minus whatever the venue charges to trade. If yes is at
          63 and no is at 40, someone is being charged the difference, and it is worth noticing before
          the trade rather than after.
        </p>
      </div>

      <div>
        <h2>What moves the price</h2>
        <ul>
          <li>
            <b>News.</b> A poll, a ruling, an injury, a leaked draft. The crowd reprices and the price
            is the news with a number on it.
          </li>
          <li>
            <b>Size.</b> Somebody buying a lot of yes has to pay more for the last shares than the
            first, so a large trade leaves the price higher than it found it.
          </li>
          <li>
            <b>Time.</b> As the deadline gets closer, a question stops being about possibility and
            starts being about what has already happened. Prices get sharp, then stop moving.
          </li>
        </ul>
      </div>

      <div>
        <h2>Why a 4% market is not a wasted market</h2>
        <p className="mt-2">
          A share at 4 cents pays a dollar if it happens. Buy a hundred shares for four dollars, and
          one time in twenty-five you get a hundred back. The question is not whether it feels likely.
          The question is whether the real chance is better than the price, and at four cents it only
          has to be better than 4% for the trade to make sense on average.
        </p>
        <p className="mt-2">
          The same goes the other way. An 85 cent market that you think is really 70 is a bad buy, no
          matter how confident it looks. A price is not a prediction of what will happen. It is a
          threshold for whether the trade is worth taking.
        </p>
      </div>

      <div>
        <h2>What the app puts on screen</h2>
        <p className="mt-2">
          The chance comes first and it comes large, because that is the question you are actually
          asking when you open a market. Under it sit the spread and the volume, which tell you
          whether the number is backed by anybody. A market with no volume has a price the same way a
          street with no houses has a postcode.
        </p>
      </div>

      <div>
        <h2>Questions people ask</h2>
        <p className="mt-4">
          <b>Why does the price move when nobody is talking?</b> Because somebody is trading. Every
          price change is a trade, even a quiet one.
        </p>
        <p className="mt-4">
          <b>What does 0.1% mean?</b> That the market thinks it is all but settled against. The shares
          are cheap because they usually pay nothing.{" "}
          <Link href="/blog/what-is-a-prediction-market">What a prediction market is</Link>.
        </p>
        <p className="mt-4">
          <b>Can a price be wrong?</b> Constantly. Thin markets, stale news and one big trader can all
          put a price somewhere the truth is not. That gap is where the interesting trades are.
        </p>
      </div>
    </BlogShell>
  );
}

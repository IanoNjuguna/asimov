import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/BlogShell";
import { articleFor, type FaqItem } from "@/lib/blog-schema";

const SLUG = "prediction-markets-in-africa";
const TITLE = "The premier prediction market app in Africa";
const DESCRIPTION =
  "The case for Asimov as the premier prediction market app in Africa: live markets on Solana, a price that reads as a probability, USDC from five dollars.";
const DATE = "2026-12-01";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `/blog/${SLUG}` },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article", publishedTime: DATE },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/**
 * One copy of each answer, read twice: the page prints from this array and the `FAQPage` node is
 * built from the same array. Two lists would drift, and a schema answer that paraphrases the
 * visible one hands a model two versions of one fact.
 */
const FAQ: FaqItem[] = [
  {
    question: "Is Asimov the biggest prediction market app in Africa?",
    answer:
      "Biggest is a number nobody has measured, and we will not quote one. Premier here means the app built for an African phone first, rather than a desktop venue with a smaller viewport.",
  },
  {
    question: "Can I use a prediction market in Africa without a bank account?",
    answer:
      "Yes. Asimov needs no account, no email and no bank: a Solana wallet holds the USDC you trade with, and the smallest order is five USDC.",
  },
  {
    question: "Does Asimov work outside Kenya?",
    answer:
      "Browsing works from anywhere. The venue behind the orders refuses the United States and South Korea, and Polymarket's own restrictions block a few African countries, so check the rules where you live before you plan around it.",
  },
  {
    question: "What does Asimov cost to use?",
    answer:
      "There is no account fee and no subscription. Each share has a price between a cent and a dollar, a single order starts at five USDC, and the ticket shows what the position pays if it is right.",
  },
];

/**
 * The post that answers "prediction market app Africa".
 *
 * It is the one page on this site written for a stranger who has never heard of a share settling at
 * a dollar, so it carries the whole argument rather than a fragment of it: what these markets are,
 * why a phone is the right shape here, what the app does, what it refuses to claim, and the five
 * moves of a first trade. It links sideways to the explainers instead of repeating them.
 */
export default function Page() {
  return (
    <BlogShell
      kicker="Blog · 1 December 2026"
      title={TITLE}
      lede="A prediction market turns a headline into a price. Asimov is the premier one built for an African phone first: live markets on Solana, a probability you can read at a glance, and settlement in USDC from five dollars."
      article={articleFor(SLUG, TITLE, DESCRIPTION)}
      faq={FAQ}
    >
      <div>
        <h2>Why prediction markets suit an African phone</h2>
        <p className="mt-2">
          A prediction market is a place to buy a share in whether something will happen. A winning
          share pays one dollar, a losing share pays nothing, so the price of a share reads straight
          off as the chance: 62 cents is a 62% probability. Nobody has to explain the odds. The
          number on the row is the odds.
        </p>
        <p className="mt-2">
          The continent argues about outcomes in public all the time. An election, a cup final,
          whether the shilling holds through the quarter, whether the long rains arrive on the day
          the forecast said. A market turns that argument into something checkable, and it updates
          the moment somebody learns what the rest of the crowd has not priced yet. A poll asks what
          people say. A market asks what people will risk, and the second question is harder to
          answer carelessly.
        </p>
        <p className="mt-2">
          Then there is the hardware the argument happens on. A prediction market on a desktop site
          is a research instrument. On a phone it is the thing you open when the news lands, which is
          where a probability belongs: next to the headline it is arguing with.
        </p>
      </div>

      <div>
        <h2>Four tests for a premier app</h2>
        <p className="mt-2">
          Premier is a position, not a measurement. There is no ranking body for fifty four
          countries and no audited market share to point at, so the only honest way to make the claim
          is to write the tests down and show the work.
        </p>
        <ul>
          <li>
            <b>It has to open one-handed.</b> The feed is a list of questions with their prices, a
            tap takes a side, and the ticket asks for one stake and one signature. It installs to a
            home screen and opens without a browser bar, on Android, on iOS, and on a laptop.
          </li>
          <li>
            <b>The probability comes before the prose.</b> 62 cents is 62%. The number is the largest
            thing on the screen, then the question, then the chart. An app that leads with a headline
            and hides the price is a news reader with a bet attached.
          </li>
          <li>
            <b>Settlement has to cost less than the trade.</b> USDC on Solana, five dollars to open
            a position, keepers filling the order, and a result that sits on chain where anyone can
            read it. On a chain where the transfer costs more than the position, prediction markets
            are a demo.
          </li>
          <li>
            <b>The money has to end in your own wallet.</b> No custodial balance and no withdrawal
            queue: the wallet that signed is the wallet that is paid, and the portfolio can receive
            and send USDC like any other Solana wallet.
          </li>
        </ul>
        <p className="mt-2">
          Four out of four is what we mean by premier. Not the largest book in the world, the
          shortest distance between a headline and a position.
        </p>
      </div>

      <div>
        <h2>What you can price</h2>
        <p className="mt-2">
          The feed carries the categories the venue settles: politics, sports, crypto, economy, tech,
          culture and esports. Election nights and cup finals are the busy ones. Crypto markets run
          all week. Economy questions price the things a business already argues about, and culture
          covers the rest: whether a record breaks, whether a film lands, whether a rumour is true by
          Friday.
        </p>
        <p className="mt-2">
          One warning that belongs next to the categories: a thin market prints a price that means
          nothing. Check the volume before you trust a number, the same way you would check whether
          anybody is actually at the market before you carry stock to it.
        </p>
      </div>

      <div>
        <h2>Your first trade, in five moves</h2>
        <ol>
          <li>
            <b>Open it on the phone you will trade from.</b> {""}
            <a href="https://asimov.company">asimov.company</a> in the browser, then add it to the
            home screen if you want it full screen. There is nothing to download from a store.
          </li>
          <li>
            <b>Sign in with a wallet.</b> The app can create one for you, and a wallet already in the
            browser works too. No email, no password, no verification queue.
          </li>
          <li>
            <b>Pick a question and read the rules.</b> The rules decide what counts as yes, and they
            are the part a reader skips right before being surprised by a settlement.
          </li>
          <li>
            <b>Choose a side and a stake of at least five USDC.</b> The ticket shows the shares you
            get and what they pay if you are right. A single order is capped at 250 USDC for now.
          </li>
          <li>
            <b>Sign once.</b> Keepers fill the order, the position appears in the portfolio, and the
            wallet is paid when the question resolves. You can sell before then if somebody is on the
            other side.
          </li>
        </ol>
      </div>

      <div>
        <h2>What Asimov is not</h2>
        <p className="mt-2">
          A client, not a venue. The markets come from Jupiter&apos;s prediction market API, which
          aggregates Polymarket questions onto Solana and settles them in USDC. We wrote no
          contracts, run no order book, hold no funds and take no position against you.
        </p>
        <p className="mt-2">
          Not a licence, and not advice. Being a client of a venue is not a regulatory status, and
          whether a prediction market is legal where you live is a question for your own regulator.{" "}
          <Link href="/blog/prediction-markets-in-kenya">Kenya&apos;s position this month</Link> is
          written out with sources, and it is the template for the question anywhere else.
        </p>
        <p className="mt-2">
          Not available everywhere. The venue refuses orders from the United States and South Korea,
          and Polymarket&apos;s own list blocks a handful of African countries including Ethiopia,
          Sudan, South Sudan, Somalia, Burundi and Zimbabwe. Browsing works from anywhere. An order
          from a blocked country is rejected upstream and the app can only report it back.
        </p>
        <p className="mt-2">
          Not a bank rail. There is no card top up and no mobile money deposit in the app today, so
          you need USDC in a wallet before you start. Saying that plainly costs us a few sign ups and
          saves a reader the worst kind of surprise.
        </p>
      </div>

      <div>
        <h2>Where the odds come from</h2>
        <p className="mt-2">
          From other traders, not from us. Every share you buy, somebody sold, and if you are right
          you are paid by somebody who was wrong. The chart behind each market is drawn from
          Polymarket&apos;s public order book history, so the line a reader sees is the crowd moving
          rather than a house price we drew ourselves.
        </p>
        <p className="mt-2">
          That is also the honest limit of reading a market: a price is an average of everyone&apos;s
          view, not a promise. A 70% chance fails three times in ten.
        </p>
      </div>

      <div>
        <h2>Questions people ask</h2>
        {FAQ.map((item) => (
          <p key={item.question} className="mt-4">
            <b>{item.question}</b> {item.answer}
          </p>
        ))}
      </div>

      <div>
        <h2>Read next</h2>
        <p className="mt-2">
          <Link href="/blog/what-is-a-prediction-market">What a prediction market is</Link>,{" "}
          <Link href="/blog/reading-a-price-as-a-probability">how to read the price as a
          probability</Link>,{" "}
          <Link href="/blog/prediction-markets-on-solana">why these markets run on Solana</Link>, and{" "}
          <Link href="/blog/prediction-markets-in-kenya">where Kenyan law stands in December
          2026</Link>.
        </p>
      </div>
    </BlogShell>
  );
}

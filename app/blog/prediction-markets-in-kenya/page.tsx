import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/BlogShell";
import { articleFor } from "@/lib/blog-schema";

const TITLE = "Prediction markets in Kenya: what is legal in December 2026";
const DESCRIPTION =
  "Trading is not banned and no platform is licensed. Kenya’s gambling regulator says prediction markets are gambling and plans a licence; the crypto law covers the platforms themselves. Here is what each says, with sources.";
const DATE = "2026-12-01";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/blog/prediction-markets-in-kenya" },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article", publishedTime: DATE },
};

export default function Page() {
  return (
    <BlogShell
      kicker="Blog · 1 December 2026"
      title="Prediction markets in Kenya: what is legal in December 2026"
      lede="The short answer: trading is not banned, no platform is licensed, and two different regulators each think the question is theirs."
      article={articleFor("prediction-markets-in-kenya", TITLE, DESCRIPTION)}
    >
      <div>
        <h2>The three sentences that answer it</h2>
        <ul>
          <li>
            <b>Using one is not illegal.</b> No Kenyan law prohibits a person from buying a position
            on a future event.
          </li>
          <li>
            <b>Running one is unlicensed.</b> The Gambling Regulatory Authority says prediction
            markets are gambling, and the licence it plans for them has not opened.
          </li>
          <li>
            <b>The platform may also be a virtual asset business.</b> Since July 2026 the crypto rules
            reach foreign providers that serve Kenyan users, whether or not they have an office here.
          </li>
        </ul>
        <p className="mt-4">
          That combination is not a loophole and it is not a ban. It is a gap between two regimes
          that both intend to close it.
        </p>
      </div>

      <div>
        <h2>What the gambling regulator says</h2>
        <p className="mt-2">
          The Gambling Regulatory Authority (GRA), which replaced the Betting Control and Licensing
          Board, treats prediction markets as gambling. Its director general, Peter Karimi, put the
          reasoning plainly in an interview with Business Daily on 18 October 2026: gambling is about
          outcomes that have not happened yet, and prediction is about outcomes that have not happened
          yet, so no skill is required.{" "}
          <a
            href="https://www.businessdailyafrica.com/bd/corporate/companies/inside-the-future-prediction-market-and-how-it-works-5636786"
            target="_blank"
            rel="noreferrer"
          >
            The interview
          </a>
          .
        </p>
        <p className="mt-2">
          He also said the GRA is preparing a dedicated licence category for prediction markets in its
          2026/27 cycle. As of December 2026 no start date, application requirements or list of
          permitted event types has been published, and three platforms operating into Kenya (5050
          Markets, EvenMarket and Spreadhit) were reported as unlicensed in October.
        </p>
        <p className="mt-2">
          The route exists without a new law. The Gambling Control Act 2025 lists online bookmaker,
          online lottery and online casino licences, and allows the regulator to add categories through
          regulations.
        </p>
      </div>

      <div>
        <h2>What the crypto law says</h2>
        <p className="mt-2">
          Kenya passed the Virtual Asset Service Providers Act in 2025 (Act No. 20 of 2025). It was
          gazetted on 21 October 2025 and took effect on 4 November 2025, and it puts licensing and
          supervision with the Central Bank of Kenya and the Capital Markets Authority.{" "}
          <a
            href="https://cma.or.ke/download/68/public_notice/5875/commencement-of-the-virtual-assets-service-providers-act-2025-approved-advert.pdf"
            target="_blank"
            rel="noreferrer"
          >
            CMA commencement notice
          </a>
          .
        </p>
        <p className="mt-2">
          The Regulations that make it operable were published on 22 July 2026. They cover virtual
          asset exchanges, token issuance, wallet providers, stablecoin issuers and tokenisation, and
          they apply to anyone offering those services in or from Kenya, including providers with no
          physical presence here that target the Kenyan market or earn from it.{" "}
          <a
            href="https://www.pwc.com/ke/en/assets/pdf/legal-alert-virtual-assets-service-providers-2026.pdf"
            target="_blank"
            rel="noreferrer"
          >
            PwC’s read of the Regulations
          </a>
          .
        </p>
        <p className="mt-2">
          Positions on these markets settle in USDC, on Solana, from a self custodial wallet. That is
          virtual asset activity in the ordinary sense of the words.
        </p>
      </div>

      <div>
        <h2>Which one applies to you</h2>
        <p className="mt-2">
          <b>If you are trading:</b> you are a customer. The law that bites is not aimed at you, and
          no Kenyan rule says you cannot hold a position. What you do owe, on any gain, is tax, and
          the Kenya Revenue Authority treats cryptocurrency gains as income.
        </p>
        <p className="mt-2">
          <b>If you are operating:</b> you are squarely inside both conversations. A platform that
          takes Kenyan users, matches their orders or holds their funds needs to be able to answer the
          GRA and the CMA. Nobody can answer the GRA yet, because the application does not exist.
        </p>
      </div>

      <div>
        <h2>Is Polymarket blocked in Kenya?</h2>
        <p className="mt-2">
          No. Kenya does not appear on Polymarket’s published list of restricted countries. Several of
          its neighbours do: Ethiopia, Sudan, South Sudan, Somalia, Burundi and Zimbabwe are all
          blocked.{" "}
          <a
            href="https://help.polymarket.com/en/articles/13364163-geographic-restrictions"
            target="_blank"
            rel="noreferrer"
          >
            Polymarket’s geographic restrictions
          </a>
          .
        </p>
        <p className="mt-2">
          That list is the venue’s own policy, not Kenyan law, and it can change without notice.
        </p>
      </div>

      <div>
        <h2>What Asimov is, and what it is not</h2>
        <p className="mt-2">
          A client. The markets come from Jupiter’s prediction market API, which aggregates Polymarket
          questions onto Solana and settles in USDC. We wrote no contracts, run no order book, hold no
          funds and take no position against you. Your wallet signs and your wallet is paid.
        </p>
        <p className="mt-2">
          Being a client is not a licence, and this page is not one either. If you run a platform
          rather than read one, the two regimes above are your problem to solve, and they will need a
          lawyer rather than a blog post.
        </p>
      </div>

      <div>
        <h2>What to watch</h2>
        <ul>
          <li>
            <b>The GRA licence.</b> When the category is published, the question stops being
            theoretical: platforms either apply, or stop taking Kenyan users.
          </li>
          <li>
            <b>The CMA register.</b> The licensing framework exists now. A published register of
            licensed virtual asset providers is the clearest signal of who is inside the perimeter.
          </li>
          <li>
            <b>Tax guidance.</b> KRA’s treatment of trading gains is the rule most likely to reach an
            ordinary user first.
          </li>
        </ul>
      </div>

      <div>
        <h2>Questions people ask</h2>
        <p className="mt-4">
          <b>Can I be prosecuted for using a prediction market in Kenya?</b> No Kenyan law creates
          that offence. The regulated activity is operating a gambling or virtual asset business
          without a licence.
        </p>
        <p className="mt-4">
          <b>Do I need a licence to trade?</b> No. Licences attach to the operator, not the customer.
        </p>
        <p className="mt-4">
          <b>Is this gambling in Kenyan law?</b> The regulator says it is. A court has not been asked,
          and the licence category that would settle the question has not been published.
        </p>
        <p className="mt-4">
          <b>Do I pay tax on a win?</b> Gains are income for KRA’s purposes. Keep records of what you
          put in and what you took out.
        </p>
      </div>

      <div>
        <h2>Sources and dates</h2>
        <p className="mt-2">
          Written 1 December 2026. Facts are attributed and dated because this area moves: the crypto
          regulations are four months old, the gambling licence is unannounced, and either could change
          the answer above. Not legal advice, and not a substitute for a Kenyan lawyer’s opinion on
          your own facts.
        </p>
        <p className="mt-2">
          Read next:{" "}
          <Link href="/blog/prediction-markets-in-africa">the case for Asimov in Africa</Link>,{" "}
          <Link href="/blog/what-is-a-prediction-market">what a prediction market is</Link>,{" "}
          <Link href="/blog/reading-a-price-as-a-probability">how to read the price</Link>, and{" "}
          <Link href="/blog/prediction-markets-on-solana">why these markets run on Solana</Link>.
        </p>
      </div>
    </BlogShell>
  );
}

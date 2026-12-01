import Link from "next/link";
import { POST_TRAIL, blogPosting, breadcrumbs, faqPage, type Article, type FaqItem } from "@/lib/blog-schema";

/**
 * The shell the blog posts share.
 *
 * These pages exist for a reader who arrived from somewhere else: a search result, a message from a
 * friend, a question typed into an assistant. So they are not the app. No dock, no wallet, no data
 * behind them, and a width that a paragraph can breathe in rather than the 390px column the product
 * lives in.
 *
 * The type is the product's type. Same family, same ink, same hairline. A reader who lands here and
 * then taps through should not feel they changed sites.
 *
 * A post passes `article` and the shell publishes the structured data for it. The index passes
 * nothing, because the index is not an article and a `BlogPosting` node on a list of links would
 * describe a document that does not exist. The FAQ node arrives with the questions the page prints,
 * so the two can never disagree about how many there are.
 */
export function BlogShell({
  kicker,
  title,
  lede,
  article,
  faq,
  children,
}: {
  kicker: string;
  title: string;
  lede: string;
  article?: Article;
  faq?: FaqItem[];
  children: React.ReactNode;
}) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const nodes = article
    ? [
        blogPosting(article, origin),
        breadcrumbs(POST_TRAIL(article.slug, article.title), origin),
        faq ? faqPage(faq) : null,
      ].filter((node) => node !== null)
    : [];

  return (
    <div className="flex min-h-dvh flex-col">
      {nodes.length > 0 ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(nodes) }}
        />
      ) : null}
      <header className="mx-auto flex w-full max-w-[720px] items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-4">
        <Link href="/" className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
          asimov
        </Link>
        <Link href="/markets" className="btn btn-sm">
          Open the markets
        </Link>
      </header>
      <div className="h-[2px] w-full bg-field" />

      <main className="mx-auto w-full max-w-[720px] flex-1 px-5 pb-16 pt-8">
        <p className="label text-muted">{kicker}</p>
        <h1 className="mt-2 text-balance text-[clamp(30px,6vw,44px)] font-semibold leading-[1.02] tracking-[-0.03em] text-ink">
          {title}
        </h1>
        <p className="mt-4 max-w-[58ch] text-[17px] leading-[1.55] text-ink">{lede}</p>

        <div className="mt-8 flex flex-col gap-6 text-[16px] leading-[1.65] text-muted [&_a]:text-ink [&_a]:underline [&_a]:decoration-line [&_a]:underline-offset-4 [&_b]:font-semibold [&_b]:text-ink [&_h2]:mt-4 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:tracking-[-0.01em] [&_h2]:text-ink [&_li]:pl-1 [&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-2 [&_ol]:pl-5 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
          {children}
        </div>

        <div className="mt-12 border-t border-line pt-6">
          <p className="text-[15px] leading-[1.6] text-muted">
            Asimov shows live prediction markets on a phone, one-handed. A price is a probability, and
            the app is built so you can read the chance before you read anything else.{" "}
            <Link href="/markets" className="text-ink underline decoration-line underline-offset-4">
              Open the markets
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}

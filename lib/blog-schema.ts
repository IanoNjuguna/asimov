/**
 * The structured data a post publishes, built as plain objects so it can be tested.
 *
 * Three nodes, three jobs. `BlogPosting` describes the article (its headline, its date, the page it
 * lives on), `BreadcrumbList` describes where that page sits, and `FAQPage` repeats the questions the
 * page actually shows. A node may only describe its own document: the index publishes none of this,
 * and a post without a question block publishes no `FAQPage`.
 *
 * Everything is absolute because the reader is a machine that has no idea which host served the
 * page. That is also why a build with no `NEXT_PUBLIC_SITE_URL` returns nothing rather than a
 * relative URL: a relative `item` is invalid, and an invalid node is worse than an absent one.
 */

import { postBySlug } from "@/lib/posts";

export type Article = { slug: string; title: string; date: string; description: string };

export type FaqItem = { question: string; answer: string };

export type Node = Record<string, unknown>;

const NODE = "@type";

const absolute = (origin: string, path: string) => `${origin.replace(/\/+$/, "")}${path}`;

/**
 * What a page hands the shell: its own heading and description, and the date it does not own.
 *
 * The date comes from the registry, because the index, the sitemap and this node all read that list.
 * A post with no registry entry gets no node at all, which is the failure worth having: the page
 * would also be missing from the sitemap, and a `BlogPosting` with a guessed date hides that.
 */
export function articleFor(slug: string, title: string, description: string): Article | undefined {
  const post = postBySlug(slug);
  return post ? { slug, title, date: post.date, description } : undefined;
}

/** The post itself. The description is the page's own metadata description, not a second sentence. */
export function blogPosting(article: Article, origin: string): Node | null {
  if (!origin) return null;
  const url = absolute(origin, `/blog/${article.slug}`);

  return {
    "@context": "https://schema.org",
    [NODE]: "BlogPosting",
    headline: article.title,
    description: article.description,
    datePublished: article.date,
    dateModified: article.date,
    url,
    mainEntityOfPage: { [NODE]: "WebPage", "@id": url },
    inLanguage: "en",
    author: { [NODE]: "Organization", name: "Asimov", url: origin },
    publisher: { [NODE]: "Organization", name: "Asimov", url: origin },
  };
}

/** Where the page sits, in the order a breadcrumb is read. One `ListItem` per stop. */
export function breadcrumbs(trail: Array<{ name: string; path: string }>, origin: string): Node | null {
  if (!origin) return null;

  return {
    "@context": "https://schema.org",
    [NODE]: "BreadcrumbList",
    itemListElement: trail.map((stop, i) => ({
      [NODE]: "ListItem",
      position: i + 1,
      name: stop.name,
      item: absolute(origin, stop.path),
    })),
  };
}

/**
 * The question block, one `Question` per item the page renders.
 *
 * The answer is the sentence the page prints, verbatim and in full, because this is the unit an
 * assistant lifts: a schema answer that paraphrases the visible one gives a model two versions of
 * the same fact to choose between.
 */
export function faqPage(items: FaqItem[]): Node | null {
  if (items.length === 0) return null;

  return {
    "@context": "https://schema.org",
    [NODE]: "FAQPage",
    mainEntity: items.map((item) => ({
      [NODE]: "Question",
      name: item.question,
      acceptedAnswer: { [NODE]: "Answer", text: item.answer },
    })),
  };
}

/** The trail every post walks. One place, so a new section does not get a new shape. */
export const POST_TRAIL = (slug: string, title: string) => [
  { name: "Asimov", path: "/" },
  { name: "Blog", path: "/blog" },
  { name: title, path: `/blog/${slug}` },
];

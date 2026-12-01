import { describe, expect, test } from "bun:test";
import { POST_TRAIL, articleFor, blogPosting, breadcrumbs, faqPage } from "@/lib/blog-schema";
import { postBySlug } from "@/lib/posts";

const ORIGIN = "https://asimov.company";
const ARTICLE = {
  slug: "prediction-markets-on-solana",
  title: "Prediction markets on Solana",
  date: "2026-12-01",
  description: "Why these markets run on a cheap chain.",
};

describe("blogPosting", () => {
  test("describes the article it was given, on the page it lives on", () => {
    const node = blogPosting(ARTICLE, ORIGIN)!;

    expect(node["@type"]).toBe("BlogPosting");
    expect(node.headline).toBe(ARTICLE.title);
    expect(node.description).toBe(ARTICLE.description);
    expect(node.datePublished).toBe(ARTICLE.date);
    expect(node.url).toBe(`${ORIGIN}/blog/${ARTICLE.slug}`);
    expect(node.mainEntityOfPage).toEqual({ "@type": "WebPage", "@id": `${ORIGIN}/blog/${ARTICLE.slug}` });
  });

  test("a trailing slash on the origin does not double it", () => {
    expect(blogPosting(ARTICLE, `${ORIGIN}/`)!.url).toBe(`${ORIGIN}/blog/${ARTICLE.slug}`);
  });

  test("no origin means no node, because a relative url is invalid", () => {
    expect(blogPosting(ARTICLE, "")).toBeNull();
  });
});

describe("breadcrumbs", () => {
  test("numbers the stops from one and makes every item absolute", () => {
    const node = breadcrumbs([{ name: "Blog", path: "/blog" }, { name: "A post", path: "/blog/a" }], ORIGIN)!;
    const items = node.itemListElement as Array<Record<string, unknown>>;

    expect(items.map((item) => item.position)).toEqual([1, 2]);
    expect(items.map((item) => item.item)).toEqual([`${ORIGIN}/blog`, `${ORIGIN}/blog/a`]);
  });

  test("the trail every post walks ends at the post itself", () => {
    const trail = POST_TRAIL(ARTICLE.slug, ARTICLE.title);

    expect(trail.at(-1)).toEqual({ name: ARTICLE.title, path: `/blog/${ARTICLE.slug}` });
    expect(trail[0]).toEqual({ name: "Asimov", path: "/" });
  });

  test("no origin means no node", () => {
    expect(breadcrumbs(POST_TRAIL(ARTICLE.slug, ARTICLE.title), "")).toBeNull();
  });
});

describe("faqPage", () => {
  test("one Question per item, and the answer is the page's own sentence", () => {
    const items = [
      { question: "Does it work here?", answer: "Yes, browsing does." },
      { question: "What does it cost?", answer: "Five USDC to open a position." },
    ];
    const node = faqPage(items)!;
    const questions = node.mainEntity as Array<Record<string, unknown>>;

    expect(questions).toHaveLength(2);
    expect(questions[0].name).toBe(items[0].question);
    expect((questions[0].acceptedAnswer as Record<string, unknown>).text).toBe(items[0].answer);
  });

  test("a page with no questions publishes no node", () => {
    expect(faqPage([])).toBeNull();
  });
});

describe("articleFor", () => {
  test("takes the date from the registry, so a post cannot carry two", () => {
    const article = articleFor(ARTICLE.slug, ARTICLE.title, ARTICLE.description)!;

    expect(article.date).toBe(postBySlug(ARTICLE.slug)!.date);
    expect(article.title).toBe(ARTICLE.title);
  });

  test("an unregistered slug gets no node rather than a guessed date", () => {
    expect(articleFor("not-a-post", "Title", "Description")).toBeUndefined();
  });
});

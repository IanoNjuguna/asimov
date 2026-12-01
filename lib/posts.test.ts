import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { POSTS, postBySlug, postDate, sortedPosts } from "@/lib/posts";
import sitemap from "@/app/sitemap";

/**
 * The registry is what the index, the sitemap and `llms.txt` all read, so a mistake in it is a
 * mistake in three places at once. These are the four ways it has gone wrong or would: a slug with
 * no route behind it, a route with no slug (a page no index links to), a duplicated slug, and a
 * title or lede that ships with an em dash in it.
 */

const ORIGIN = "https://asimov.company";
const pageFile = (slug: string) => new URL(`../app/blog/${slug}/page.tsx`, import.meta.url);

describe("the registry", () => {
  test("no two posts share a slug", () => {
    expect(new Set(POSTS.map((post) => post.slug)).size).toBe(POSTS.length);
  });

  test("every post has a route behind it", () => {
    for (const post of POSTS) {
      expect(existsSync(pageFile(post.slug))).toBe(true);
    }
  });

  test("every route under app/blog is a post in the registry", () => {
    const routes = readdirSync(new URL("../app/blog", import.meta.url), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(new URL(`../app/blog/${entry.name}/page.tsx`, import.meta.url)))
      .map((entry) => entry.name)
      .sort();

    expect(routes).toEqual(POSTS.map((post) => post.slug).sort());
  });

  test("a title and a lede carry no em dash, because these are the words that ship", () => {
    for (const post of POSTS) {
      expect(post.title).not.toContain("\u2014");
      expect(post.lede).not.toContain("\u2014");
    }
  });

  test("a slug resolves to its own post, and an unknown one to nothing", () => {
    const post = POSTS[0];
    expect(postBySlug(post.slug)?.title).toBe(post.title);
    expect(postBySlug("no-such-post")).toBeUndefined();
  });

  test("newest first, and the order field breaks the ties a same-day batch creates", () => {
    const sorted = sortedPosts();

    expect(sorted).toHaveLength(POSTS.length);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].date === sorted[i - 1].date) {
        expect(sorted[i - 1].order).toBeLessThan(sorted[i].order);
      } else {
        expect(sorted[i - 1].date > sorted[i].date).toBe(true);
      }
    }
  });

  test("a date prints as words, in the reader's order rather than the machine's", () => {
    expect(postDate("2026-12-01")).toBe("1 December 2026");
  });
});

describe("the sitemap", () => {
  /** The list is built from the environment, so each case sets it and puts it back. */
  function withSite<T>(site: string | undefined, run: () => T): T {
    const saved = process.env.NEXT_PUBLIC_SITE_URL;
    if (site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = site;
    try {
      return run();
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = saved;
    }
  }

  test("names the index and every post, newest list first", () => {
    const urls = withSite(ORIGIN, () => sitemap().map((entry) => entry.url));

    expect(urls).toContain(`${ORIGIN}/blog`);
    for (const post of POSTS) {
      expect(urls).toContain(`${ORIGIN}/blog/${post.slug}`);
    }
  });

  test("a build with no site url publishes no list rather than a relative one", () => {
    expect(withSite(undefined, () => sitemap())).toEqual([]);
  });
});

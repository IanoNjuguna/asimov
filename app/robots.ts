import type { MetadataRoute } from "next";

/**
 * What a crawler may read, and where the list of pages is.
 *
 * The API is shut: it is machine traffic, and a crawler walking it spends the venue's rate limit on
 * JSON it will not rank.
 *
 * The wallet screens are NOT shut here, on purpose. A disallowed page is never crawled, so the
 * `noindex` on those pages is never read, and a URL that is linked from somewhere else can still be
 * indexed on the strength of the link alone. They are crawlable and marked `noindex` instead.
 *
 * Everything else is open, including the market pages: a settled question with a live probability is
 * the one thing on this site worth finding from a search.
 */
export default function robots(): MetadataRoute.Robots {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/"],
      },
    ],
    ...(site ? { sitemap: `${site}/sitemap.xml`, host: site } : {}),
  };
}

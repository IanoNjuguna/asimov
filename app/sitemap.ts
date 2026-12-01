import type { MetadataRoute } from "next";
import { sortedPosts } from "@/lib/posts";

/**
 * The three pages that stand on their own, and nothing else.
 *
 * Market pages are deliberately absent: there are thousands of them, they change every day, and a
 * sitemap is a list a crawler can trust to still be there next week. They are reachable from
 * `/markets`, which is reachable from here, and that is enough for a crawler that follows links.
 *
 * A path in this file that has no route behind it is a promise that answers 404, so this list is
 * short on purpose and every entry is a page a stranger can land on.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  if (!site) return [];

  const now = new Date();
  return [
    { url: `${site}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${site}/markets`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${site}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${site}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    // From the same list the index reads: a post that is not in the index is not in here either.
    ...sortedPosts().map((post) => ({
      url: `${site}/blog/${post.slug}`,
      lastModified: new Date(post.date),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}

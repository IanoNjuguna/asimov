import type { Metadata } from "next";
import Link from "next/link";
import { BlogShell } from "@/components/blog/BlogShell";
import { postDate, sortedPosts } from "@/lib/posts";

const TITLE = "Blog";
const DESCRIPTION =
  "Notes on prediction markets in Africa: what a share buys, how to read a price as a probability, why these markets run on a cheap chain, and where Kenyan law stands.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/blog" },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website" },
};

/**
 * The index.
 *
 * It exists because `/learn` did not: a section with pages but no front door answered "This page is
 * not here" to anyone who trimmed the URL, and the sitemap was linking into a space with no entry.
 *
 * Rows, not cards: a date, a title, a line. The list is short today and a reader should be able to
 * see all of it without scrolling, which is also why there is no pagination to build.
 */
export default function Page() {
  return (
    <BlogShell
      kicker="Blog"
      title="Notes on prediction markets in Africa"
      lede="What a share buys, how to read the price as a probability, why these markets run on a cheap chain, who they are for across Africa, and where Kenyan law stands this month."
    >
      <div className="flex flex-col">
        {sortedPosts().map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="group flex flex-col gap-1 border-t border-line py-5 first:border-t-0 first:pt-0"
          >
            <span className="label text-muted">{postDate(post.date)}</span>
            <span className="text-[19px] font-semibold leading-snug tracking-[-0.01em] text-ink group-hover:underline group-hover:decoration-line group-hover:underline-offset-4">
              {post.title}
            </span>
            <span className="max-w-[52ch] text-[15px] leading-relaxed text-muted">{post.lede}</span>
          </Link>
        ))}
      </div>
    </BlogShell>
  );
}

/**
 * The blog, as data rather than as directory listing.
 *
 * One list, because three things read it and they must not disagree: the index at `/blog`, the
 * sitemap, and `llms.txt`. A fourth post means one entry here and nothing else.
 *
 * Sorting is newest first by `date`, which is written down rather than read from the filesystem or
 * from git: a build machine has no git history, and `stat` on a deployed file says when the worker
 * deployed, not when the page was written.
 *
 * `order` breaks a tie, and there will always be a tie on the day a batch ships: three pages written
 * in one afternoon have one date, and "alphabetical by accident" is not a reading order. Lower first.
 */
export type Post = {
  slug: string;
  title: string;
  lede: string;
  /** ISO date, the day it was written. What the index prints and what it sorts by. */
  date: string;
  /** Tie-break among posts from the same day. Lower sorts first. */
  order: number;
};

export const POSTS: Post[] = [
  {
    slug: "prediction-markets-in-africa",
    title: "The premier prediction market app in Africa",
    lede: "A price is a probability, and a phone is where the argument happens. The case for Asimov as the prediction market app built for Africa first.",
    date: "2026-12-01",
    order: 0,
  },
  {
    slug: "prediction-markets-in-kenya",
    title: "Prediction markets in Kenya: what is legal in December 2026",
    lede: "Trading is not banned, no platform is licensed, and two regulators each think the question is theirs. What each one actually says, with sources.",
    date: "2026-12-01",
    order: 1,
  },
  {
    slug: "what-is-a-prediction-market",
    title: "What is a prediction market?",
    lede: "A share pays a dollar if it happens, so the price is the odds. The idea, in plain words.",
    date: "2026-12-01",
    order: 2,
  },
  {
    slug: "reading-a-price-as-a-probability",
    title: "A price is a probability",
    lede: "Sixty-two cents means 62%. What moves the number, and why a four percent market can still be the right trade.",
    date: "2026-12-01",
    order: 3,
  },
  {
    slug: "prediction-markets-on-solana",
    title: "Prediction markets on Solana",
    lede: "Settlement has to cost less than the trade. Why these markets belong on a cheap chain, and what Asimov does not do.",
    date: "2026-12-01",
    order: 4,
  },
];

/**
 * One post, by slug. A page reads its date from here rather than writing a second copy of it, so the
 * index, the sitemap and the structured data cannot disagree about when a piece was published.
 */
export const postBySlug = (slug: string): Post | undefined => POSTS.find((post) => post.slug === slug);

/** Newest first, and within a day, the order the batch was meant to be read in. */
export const sortedPosts = (): Post[] =>
  [...POSTS].sort((a, b) => (a.date === b.date ? a.order - b.order : b.date.localeCompare(a.date)));

/** "1 December 2026", without a library and without the reader's locale guessing. */
export function postDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${d} ${months[(m ?? 1) - 1]} ${y}`;
}

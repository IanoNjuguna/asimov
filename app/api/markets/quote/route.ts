import { fail, isPubkey, readJson } from "@/lib/api";
import { CATEGORIES, listMarkets, PantaFailure, quoteMarket, type QuoteInput } from "@/lib/panta";

/** Two questions that differ only in punctuation are the same question. */
const normalise = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/**
 * The catalogue's third-party rows arrive with empty titles, so comparing against them
 * catches only markets created here, which is the case that matters: ours always carry a
 * title. This set covers the other realistic duplicate, the same person quoting the same
 * question twice in a row. It is process memory, so it forgets on restart, and it says so
 * instead of pretending to be a registry.
 */
const recentlyQuoted = new Set<string>();

/**
 * Prices a market before anything is signed. The fee is real USDC on mainnet, so the
 * number has to reach the screen before the signature, not after.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { wallet, question, resolutionRule, source, category, imageUrl } = body;

  if (!isPubkey(wallet)) return fail("A Solana wallet address is required.");
  if (typeof question !== "string" || question.trim().length < 12) {
    return fail("A question of at least 12 characters is required.", 422);
  }
  if (typeof resolutionRule !== "string" || resolutionRule.trim().length < 12) {
    return fail("A resolution rule is required, and it has to say what settles the market.", 422);
  }
  if (typeof category !== "string" || !CATEGORIES.includes(category as never)) {
    return fail(`Category must be one of ${CATEGORIES.join(", ")}.`, 422);
  }

  const now = Math.floor(Date.now() / 1000);
  // Panta's on-chain minimum is 3600s ahead of now, measured on their clock, so an exact
  // hour loses the race with network latency. Two minutes of slack buys the round trip.
  const startTime = now + 3720;
  const endTime = startTime + 7 * 24 * 3600;
  const resolutionTime = endTime + 3600;

  // A duplicate costs 5 USDC to discover the hard way. One cached read of the live catalogue
  // is cheaper, and it only ever compares the first page: a duplicate past fifty rows is
  // still possible, and this says so rather than pretending to be exhaustive.
  const wanted = normalise(question);
  const existing = await listMarkets({ status: "primary", limit: 50 }).catch(() => null);
  const duplicate = existing?.items.find((row) => normalise(row.title || row.description || "") === wanted);
  if (duplicate) {
    return fail(`That market already exists: ${duplicate.marketId}.`, 409);
  }
  if (recentlyQuoted.has(wanted)) {
    return fail("You just quoted that question. Change it, or check Explore before paying twice.", 409);
  }

  const input: QuoteInput = {
    wallet,
    question: question.trim(),
    resolutionRule: resolutionRule.trim(),
    sourcesOfTruth: typeof source === "string" && source.startsWith("http") ? [source] : ["https://asimov.app"],
    category,
    startTime,
    endTime,
    resolutionTime,
    title: (body.title as string | undefined)?.trim() || question.trim().slice(0, 64),
    description: (body.description as string | undefined)?.trim() || resolutionRule.trim().slice(0, 200),
    imageUrl:
      typeof imageUrl === "string" && imageUrl.startsWith("http")
        ? imageUrl
        : "https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/logo.png",
    region: "Global",
    marketType: "standard",
  };

  try {
    const quote = await quoteMarket(input);
    if (recentlyQuoted.size > 500) recentlyQuoted.clear();
    recentlyQuoted.add(wanted);
    return Response.json({ ...quote, startTime, endTime, resolutionTime });
  } catch (e) {
    if (e instanceof PantaFailure) {
      return fail(e.field ? `${e.message} (${e.field})` : e.message, e.status === 401 ? 503 : 422);
    }
    return fail(e instanceof Error ? e.message.slice(0, 240) : "Quote failed.", 502);
  }
}

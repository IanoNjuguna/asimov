import { fail, isPubkey, readJson } from "@/lib/api";
import { CATEGORIES, PantaFailure, quoteMarket, type QuoteInput } from "@/lib/panta";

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
    return Response.json({ ...quote, startTime, endTime, resolutionTime });
  } catch (e) {
    if (e instanceof PantaFailure) {
      return fail(e.field ? `${e.message} (${e.field})` : e.message, e.status === 401 ? 503 : 422);
    }
    return fail(e instanceof Error ? e.message.slice(0, 240) : "Quote failed.", 502);
  }
}

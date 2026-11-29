import { connection, NextResponse } from "next/server";
import { getEvent } from "@/lib/jup";

/**
 * The live tip of every outcome's line on one event: one cached event read, the same call the
 * market page and the four-second quote poll already share, so the chart's poll cannot outrun
 * the upstream limit.
 *
 * `p` is the MID, not the ask. The venue's own prices-history is quoted at the mid (measured:
 * a bracket reading 6.45c at the end of its line quotes 6.50c buy, 6.40c sell), so a tip built
 * from the ask would sit half a spread above the line it is supposed to continue.
 */
export async function GET(request: Request) {
  const eventId = new URL(request.url).searchParams.get("event");
  if (!eventId) return NextResponse.json({ error: "event required" }, { status: 400 });

  try {
    // A poll is a request, not a page: this is how the route says so, so the clock below is read
    // at request time instead of being frozen into a prerender.
    await connection();
    const event = await getEvent(eventId);
    const prices = (event.markets ?? [])
      .filter((market) => market.status === "open" && market.result === null)
      .map((market) => {
        const buy = market.pricing.buyYesPriceUsd;
        const sell = market.pricing.sellYesPriceUsd;
        // A one-sided book has no mid: the side that exists is the price.
        const micro = buy > 0 && sell > 0 ? (buy + sell) / 2 : buy || sell;
        return { marketId: market.marketId, p: micro / 1e6 };
      });

    return NextResponse.json({ at: Math.floor(Date.now() / 1000), prices });
  } catch {
    return NextResponse.json({ error: "prices unavailable" }, { status: 502 });
  }
}

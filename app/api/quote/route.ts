import { NextResponse } from "next/server";
import { getMarket } from "@/lib/jup";

/**
 * One market's pricing, for the four-second poll on the market page. Sits behind the
 * same in-process cache as everything else, so the poll cannot outrun the upstream limit.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  try {
    const market = await getMarket(id);
    return NextResponse.json({
      yes: market.pricing.buyYesPriceUsd,
      no: market.pricing.buyNoPriceUsd,
      sellYes: market.pricing.sellYesPriceUsd,
      sellNo: market.pricing.sellNoPriceUsd,
    });
  } catch {
    return NextResponse.json({ error: "quote unavailable" }, { status: 502 });
  }
}

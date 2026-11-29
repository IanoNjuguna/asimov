import { NextResponse } from "next/server";
import { getMarket } from "@/lib/jup";

/**
 * The rest of one market's rules, for the "full rules" disclosure.
 *
 * The page arrives holding the first paragraph of every outcome, because that is all it draws.
 * The remaining paragraphs are legal text behind a disclosure nobody opens before trading, so
 * they are fetched when it is opened rather than carried for every outcome in the event.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  try {
    const market = await getMarket(id);
    return NextResponse.json({ rulesPrimary: market.rulesPrimary ?? "" });
  } catch {
    return NextResponse.json({ error: "rules unavailable" }, { status: 502 });
  }
}

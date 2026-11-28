import { NextResponse } from "next/server";
import { getEventSeries, getPriceHistory, isRange, type Range } from "@/lib/history";

/**
 * The chart's data. `event=` returns every outcome's line, loudest first, which is what the
 * plot draws; `id=` keeps the single-market answer for anything that only needs one.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requested = params.get("range");
  const range: Range = isRange(requested) ? requested : "1W";
  const eventId = params.get("event");
  const marketId = params.get("id");

  if (eventId) {
    try {
      const series = await getEventSeries(eventId, range);
      return NextResponse.json({ series });
    } catch {
      return NextResponse.json({ error: "history unavailable" }, { status: 502 });
    }
  }

  if (!marketId) return NextResponse.json({ error: "id or event required" }, { status: 400 });

  try {
    const points = await getPriceHistory(marketId, range);
    return NextResponse.json({ points });
  } catch {
    return NextResponse.json({ error: "history unavailable" }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { getPriceHistory, isRange } from "@/lib/history";

/**
 * The chart's data. The first range is rendered on the server; switching a range comes
 * through here rather than reloading the page.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  const range = params.get("range");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  try {
    const points = await getPriceHistory(id, isRange(range) ? range : "1W");
    return NextResponse.json({ points });
  } catch {
    return NextResponse.json({ error: "history unavailable" }, { status: 502 });
  }
}

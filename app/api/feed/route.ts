import { NextResponse } from "next/server";
import { CATEGORIES, getFeedPage, type CategoryKey } from "@/lib/jup";

/**
 * The rest of the feed. The first page is rendered by the server; this hands the client
 * pages two, three and beyond so the list is not capped at what fits in one payload.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = Number(url.searchParams.get("start") ?? "0");
  const start = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  const requested = url.searchParams.get("c");
  const category: CategoryKey = CATEGORIES.some((c) => c.key === requested)
    ? (requested as CategoryKey)
    : "all";

  try {
    const page = await getFeedPage({ category, start });
    return NextResponse.json(page);
  } catch {
    // 502 rather than an empty page: the client needs to know this was a failure, not
    // the end of the market.
    return NextResponse.json({ error: "feed unavailable" }, { status: 502 });
  }
}

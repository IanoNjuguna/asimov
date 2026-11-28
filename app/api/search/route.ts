import { NextResponse } from "next/server";
import { searchEvents } from "@/lib/jup";

/**
 * Search, proxied so the API key stays server-side and repeated keystrokes collapse on
 * the same cached answer.
 */
export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length < 2) return NextResponse.json({ events: [] });

  try {
    const events = await searchEvents(query.slice(0, 64));
    return NextResponse.json({ events });
  } catch {
    return NextResponse.json({ error: "search unavailable" }, { status: 502 });
  }
}

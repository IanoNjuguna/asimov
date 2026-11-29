import { NextResponse } from "next/server";
import { getOrderbook } from "@/lib/jup";

/**
 * One market's book, for the disclosure on the market page.
 *
 * The page swaps outcomes without a route render, and the book is the one block it does not
 * already hold, so it asks for it here when the disclosure is opened. Same in-process cache as
 * everything else, so opening and closing a panel cannot outrun the upstream limit.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  try {
    const book = await getOrderbook(id);
    return NextResponse.json({ yes: book.yes, no: book.no });
  } catch {
    return NextResponse.json({ error: "book unavailable" }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { fail, isPubkey } from "@/lib/api";
import { getAvatar } from "@/lib/avatar";
import { PRICE_MICRO, mintsEnabled } from "@/lib/pfp";

// What the account page needs to draw the row: the picture if there is one, and whether this
// build can mint at all. A screen that offers a button no environment can honour is a dead end.
export async function GET(request: Request) {
  const wallet = new URL(request.url).searchParams.get("wallet");
  if (!isPubkey(wallet)) return fail("wallet is required.");

  const avatar = await getAvatar(wallet);
  return NextResponse.json({
    avatar,
    canMint: mintsEnabled(),
    priceMicro: String(PRICE_MICRO),
  });
}

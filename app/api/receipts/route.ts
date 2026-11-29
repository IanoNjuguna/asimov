import { NextResponse } from "next/server";
import { fail, isPubkey, upstream } from "@/lib/api";
import { getReceipts } from "@/lib/receipts";

// The wallet's own history is public information; no signature needed.
export async function GET(request: Request) {
  const owner = new URL(request.url).searchParams.get("owner");
  if (!isPubkey(owner)) return fail("owner is not a Solana address.");

  try {
    return NextResponse.json({ receipts: await getReceipts(owner) });
  } catch (e) {
    return upstream(e);
  }
}

import { NextResponse } from "next/server";
import { fail, isPubkey, upstream } from "@/lib/api";
import { checkPayout } from "@/lib/payout";

// Signs nothing and moves nothing: this only reads a balance the chain already recorded.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const owner = params.get("owner");
  const signature = params.get("signature");
  const expected = params.get("expected");

  if (!isPubkey(owner)) return fail("owner is not a Solana address.");
  if (!signature || !/^[1-9A-HJ-NP-Za-km-z]{32,90}$/.test(signature)) {
    return fail("signature is not a transaction signature.");
  }
  // Micro USDC, the unit the rest of the app carries.
  if (!expected || !/^\d+$/.test(expected)) {
    return fail("expected must be the promised payout in micro USDC.");
  }

  try {
    return NextResponse.json(await checkPayout(owner, signature, expected));
  } catch (e) {
    return upstream(e);
  }
}

import { NextResponse } from "next/server";
import { fail, isPubkey, upstream } from "@/lib/api";
import { JUPUSD_MINT, USDC_MINT } from "@/lib/jup";
import { getBalances } from "@/lib/rpc";

// Reading a wallet's own public balance is public information; no signature needed.
//
// Both mints, because a sale settles in JUPUSD: a wallet that sold a position holds nothing in
// USDC, and answering with USDC alone made a paid-out wallet look emptied.
export async function GET(request: Request) {
  const owner = new URL(request.url).searchParams.get("owner");
  if (!isPubkey(owner)) return fail("owner is not a Solana address.");

  try {
    const balances = await getBalances(owner, [USDC_MINT, JUPUSD_MINT]);
    return NextResponse.json({
      usdc: balances.amounts[USDC_MINT] ?? "0",
      jupusd: balances.amounts[JUPUSD_MINT] ?? "0",
      sol: balances.sol,
    });
  } catch (e) {
    return upstream(e);
  }
}

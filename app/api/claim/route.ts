import { NextResponse } from "next/server";
import { fail, isPubkey, readJson, upstream } from "@/lib/api";
import { buildClaim } from "@/lib/jup";
import { simulateTransaction } from "@/lib/simulate";

// Builds the unsigned payout transaction for a settled, winning position.
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { positionPubkey, ownerPubkey } = body;
  if (!isPubkey(positionPubkey)) return fail("positionPubkey is not a Solana address.");
  if (!isPubkey(ownerPubkey)) return fail("ownerPubkey is not a Solana address.");

  try {
    const claim = await buildClaim(positionPubkey, ownerPubkey);
    if (!claim.transaction) return fail("Jupiter built no claim transaction.", 502);

    // The verdict travels with the transaction, so the screen can refuse to open the wallet
    // before the user signs something the node already knows fails.
    const simulation = await simulateTransaction(claim.transaction);

    return NextResponse.json({
      transaction: claim.transaction,
      payoutUsd: claim.position?.payoutAmountUsd ?? "0",
      simulation,
    });
  } catch (e) {
    return upstream(e);
  }
}

import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { submitSignedTransaction, waitForSignature } from "@/lib/rpc";

// Generic landing route for transactions Jupiter hands back without an execution
// context, which is the case for claims.
//
// A signature is not a payout. This waits for the node to settle it before answering, so a
// transaction that failed on chain comes back as a failure instead of a success the screen
// has to guess about. A wait that runs out says "pending" rather than picking a side.
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { signedTransaction } = body;
  if (typeof signedTransaction !== "string" || !signedTransaction) {
    return fail("signedTransaction is required.");
  }

  let signature: string;
  try {
    signature = await submitSignedTransaction(signedTransaction);
  } catch (e) {
    return fail(e instanceof Error ? e.message.slice(0, 240) : "Submission failed.", 502);
  }

  // A status read that itself fails is neither a confirmation nor a failure, so it reads pending.
  const outcome = await waitForSignature(signature).catch(() => ({ state: "pending" as const }));

  if (outcome.state === "failed") {
    return NextResponse.json(
      { signature, status: "failed", error: `The transaction failed on chain: ${outcome.error}` },
      { status: 502 },
    );
  }

  return NextResponse.json({ signature, status: outcome.state });
}

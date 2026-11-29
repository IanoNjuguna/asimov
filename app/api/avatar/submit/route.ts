import { NextResponse } from "next/server";
import { fail, isPubkey, readJson } from "@/lib/api";
import { recordAvatar } from "@/lib/avatar";
import { submitMint } from "@/lib/pfp";
import { publicUrl } from "@/lib/storage";
import { waitForSignature } from "@/lib/rpc";

/**
 * Lands the wallet-signed mint and records it, in that order.
 *
 * The row is written only after the node says the transaction confirmed. A row means the reader
 * paid and the NFT exists; a failed or pending mint leaves the screen exactly as it was, which
 * is the state that costs nobody anything.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { transaction, wallet, asset } = body;
  if (typeof transaction !== "string" || !transaction) return fail("transaction is required.");
  if (!isPubkey(wallet)) return fail("wallet is required.");
  if (!isPubkey(asset)) return fail("asset is required.");

  let signature: string;
  try {
    signature = await submitMint(transaction);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Submission failed.";
    return fail(message.slice(0, 200), 502);
  }

  // A status read that itself fails is neither a confirmation nor a failure, so it reads pending.
  const outcome = await waitForSignature(signature).catch(() => ({ state: "pending" as const }));
  if (outcome.state === "failed") {
    return NextResponse.json(
      { signature, status: "failed", error: `The mint failed on chain: ${outcome.error}` },
      { status: 502 },
    );
  }
  if (outcome.state !== "confirmed") return NextResponse.json({ signature, status: "pending" });

  const imageUrl = publicUrl(`${wallet}.png`);
  if (!imageUrl) return NextResponse.json({ signature, status: "confirmed" });

  // The NFT is already owned by the wallet at this point. A row that fails to write costs the
  // avatar, not the asset, so it is reported rather than retried into a second mint.
  const recorded = await recordAvatar(wallet, { asset, imageUrl });
  return NextResponse.json({ signature, status: "confirmed", asset, recorded });
}

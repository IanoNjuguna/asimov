import { NextResponse } from "next/server";
import { fail, isPubkey, readJson, upstream } from "@/lib/api";
import { getBalances } from "@/lib/rpc";
import { simulateTransaction } from "@/lib/simulate";
import { BASE_FEE_LAMPORTS, TOKEN_ACCOUNT_RENT_LAMPORTS, buildSend, isSendAsset } from "@/lib/send";
import { JUPUSD_MINT, USDC_MINT } from "@/lib/jup";

/**
 * Builds the unsigned transfer out of the wallet.
 *
 * The checks here are the ones a mistake in the browser must not be able to skip: a real address,
 * not the sender's own, a positive amount, and enough of the asset plus the fee to actually land it.
 * Everything else the node answers better, so the built transaction travels with a simulation
 * verdict and the screen refuses to open the wallet when the node already knows it fails.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { ownerPubkey, toPubkey, asset, amount } = body;
  if (!isPubkey(ownerPubkey)) return fail("ownerPubkey is not a Solana address.");
  if (!isPubkey(toPubkey)) return fail("toPubkey is not a Solana address.");
  if (ownerPubkey === toPubkey) return fail("That is this wallet's own address.");
  if (!isSendAsset(asset)) return fail("asset must be SOL, USDC or JUPUSD.");

  const units = typeof amount === "string" ? amount : String(amount ?? "");
  if (!/^\d+$/.test(units) || BigInt(units) <= BigInt(0)) {
    return fail("amount must be a whole number of base units, greater than zero.");
  }
  const amountBase = BigInt(units);

  // The balance read is what makes this sentence specific: a sender who is short of dollars and a
  // sender who is short of SOL need different instructions, and only one of them can send at all.
  const held = await getBalances(ownerPubkey, [USDC_MINT, JUPUSD_MINT]).catch(() => null);

  if (held) {
    const lamports = BigInt(Math.round(held.sol * 1e9));
    const micro = (mint: string) => BigInt(held.amounts[mint] ?? "0");

    if (asset === "SOL") {
      if (lamports < amountBase + BigInt(BASE_FEE_LAMPORTS)) {
        return fail(
          `This wallet holds ${held.sol.toFixed(4)} SOL. That amount plus the network fee is more than it has: lower the amount and try again.`,
          409,
        );
      }
    } else {
      const have = micro(asset === "USDC" ? USDC_MINT : JUPUSD_MINT);
      if (have < amountBase) {
        return fail(
          `This wallet holds ${(Number(have) / 1e6).toFixed(2)} ${asset}. Lower the amount and try again.`,
          409,
        );
      }
      if (lamports < BigInt(BASE_FEE_LAMPORTS)) {
        return fail(
          `This wallet holds ${held.sol.toFixed(4)} SOL. Deposit at least 0.001 SOL to cover this transfer's network fee, then try again.`,
          409,
        );
      }
    }
  }

  try {
    const built = await buildSend({ owner: ownerPubkey, to: toPubkey, asset, amount: amountBase });
    const simulation = await simulateTransaction(built.transaction);

    return NextResponse.json({
      transaction: built.transaction,
      opensAccount: built.opensAccount,
      feeLamports: built.feeLamports,
      // Named for the screen to print, so the review line does not do this arithmetic itself.
      feeSol: built.feeLamports / 1e9,
      rentSol: built.opensAccount ? TOKEN_ACCOUNT_RENT_LAMPORTS / 1e9 : 0,
      simulation,
    });
  } catch (e) {
    return upstream(e);
  }
}

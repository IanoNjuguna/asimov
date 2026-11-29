import { NextResponse } from "next/server";
import { fail, isPubkey, readJson } from "@/lib/api";
import { getAvatar } from "@/lib/avatar";
import { buildMint } from "@/lib/pfp";
import { exists, publicUrl } from "@/lib/storage";

/**
 * Returns the mint transaction, built and partially signed, for the wallet to sign.
 *
 * The metadata URL is derived here from the wallet, never taken from the request: it is the
 * document upload wrote a moment ago, and checking it exists is what stops a mint that would
 * land an asset pointing at nothing.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const wallet = body.wallet;
  if (!isPubkey(wallet)) return fail("wallet is required.");

  if (await getAvatar(wallet)) return fail("This wallet already has a picture.", 409);

  const metaUrl = publicUrl(`${wallet}.json`);
  if (!metaUrl || !(await exists(`${wallet}.json`))) {
    return fail("Upload the picture first.", 409);
  }

  try {
    const built = await buildMint(wallet, metaUrl);
    return NextResponse.json(built);
  } catch (e) {
    const message = e instanceof Error ? e.message : "The mint could not be built.";
    return fail(message.slice(0, 200), 502);
  }
}

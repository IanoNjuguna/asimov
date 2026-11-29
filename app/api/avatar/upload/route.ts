import { NextResponse } from "next/server";
import { fail, isPubkey, readJson } from "@/lib/api";
import { getAvatar } from "@/lib/avatar";
import { publicUrl, putPublic, storageConfigured } from "@/lib/storage";

/** 24x24 pixel art at 8x is 192px; a PNG of that is a few kilobytes, so this is generous. */
const MAX_BYTES = 256 * 1024;

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

/**
 * Stores the picture and the metadata JSON the NFT will point at, and answers with the JSON's
 * URL. The URL is not taken from the client on the way back in: the mint route derives it from
 * the wallet, so nobody can point an asset at a document they did not upload for their own
 * wallet.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const wallet = body.wallet;
  if (!isPubkey(wallet)) return fail("wallet is required.");

  const png = body.png;
  if (typeof png !== "string") return fail("png is required.");

  const comma = png.indexOf(",");
  const bytes = Buffer.from(comma >= 0 ? png.slice(comma + 1) : png, "base64");
  if (bytes.length === 0) return fail("That image is empty.");
  if (bytes.length > MAX_BYTES) return fail("That image is too big. 256 KB or less.");
  if (!PNG_MAGIC.every((byte, index) => bytes[index] === byte)) return fail("Send a PNG.");

  if (!storageConfigured()) return fail("Storage is not configured on this build.", 503);

  const existing = await getAvatar(wallet);
  if (existing) return fail("This wallet already has a picture.", 409);

  const imagePath = `${wallet}.png`;
  const metaPath = `${wallet}.json`;
  const imageUrl = publicUrl(imagePath);
  const metaUrl = publicUrl(metaPath);
  if (!imageUrl || !metaUrl) return fail("Storage is not configured on this build.", 503);

  // The metadata is the token standard's own shape: name, description, one image. It lives
  // beside the picture so one URL is all the asset has to carry.
  const metadata = JSON.stringify({
    name: "asimov",
    description: "A profile picture minted in Asimov.",
    image: imageUrl,
    properties: { files: [{ uri: imageUrl, type: "image/png" }] },
  });

  const written =
    (await putPublic(imagePath, new Blob([new Uint8Array(bytes)], { type: "image/png" }), "image/png")) &&
    (await putPublic(metaPath, metadata, "application/json"));
  if (!written) return fail("The picture could not be stored.", 502);

  return NextResponse.json({ imageUrl, metaUrl });
}

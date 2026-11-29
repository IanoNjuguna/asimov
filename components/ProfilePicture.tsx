"use client";

// The one row that turns a wallet into a face.
//
// Nothing here builds a transaction: the mint route builds and partially signs it, this asks
// the wallet for its signature and hands the bytes back. `solana:signTransaction` is the only
// place a key is used, and it is used in the browser.
//
// The picture is 192 pixels because the art is 24, and 192 is eight of them. The canvas draws
// with smoothing off for the same reason: scaled pixel art with smoothing is a smudge.

import { useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "./Avatar";
import { useAvatar } from "./useAvatar";
import { useWallet } from "@/lib/wallet";

const TARGET = 192;

const SOLSCAN = (asset: string) => `https://solscan.io/token/${asset}`;

type Phase = "idle" | "preparing" | "building" | "signing" | "landing";

const LABEL: Record<Phase, string> = {
  idle: "Mint a picture",
  preparing: "Preparing…",
  building: "Building…",
  signing: "Sign in your wallet",
  landing: "Minting…",
};

/** Covers the square with the image, centred, without stretching it. */
function square(source: HTMLImageElement): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = TARGET;
  canvas.height = TARGET;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const side = Math.min(source.width, source.height);
  const sx = (source.width - side) / 2;
  const sy = (source.height - side) / 2;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, sx, sy, side, side, 0, 0, TARGET, TARGET);
  return canvas.toDataURL("image/png");
}

export function ProfilePicture() {
  const { account, signTransaction } = useWallet();
  const { imageUrl, asset, canMint, price, adopt } = useAvatar(account?.address ?? null);
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);

  if (!account) return null;

  const busy = phase !== "idle";

  const pick = async (file: File) => {
    setError(null);
    setPhase("preparing");
    try {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      await image.decode();
      const png = square(image);
      URL.revokeObjectURL(url);
      if (!png) throw new Error("That image could not be read.");

      setPhase("building");
      const upload = await fetch("/api/avatar/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: account.address, png }),
      });
      const stored = await upload.json().catch(() => null);
      if (!upload.ok) throw new Error(stored?.error ?? "The picture could not be stored.");

      const mint = await fetch("/api/avatar/mint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: account.address }),
      });
      const built = await mint.json().catch(() => null);
      if (!mint.ok) throw new Error(built?.error ?? "The mint could not be built.");

      setPhase("signing");
      const signed = await signTransaction(built.transaction);

      setPhase("landing");
      const landed = await fetch("/api/avatar/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction: signed, wallet: account.address, asset: built.asset }),
      });
      const result = await landed.json().catch(() => null);
      if (!landed.ok || result?.status !== "confirmed") {
        throw new Error(result?.error ?? "The mint did not confirm. Nothing was charged.");
      }

      adopt({ imageUrl: stored.imageUrl, asset: built.asset });
      setPhase("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The mint did not go through.");
      setPhase("idle");
    }
  };

  return (
    <section className="mt-4 rounded-md border border-line bg-surface p-3">
      <div className="flex items-center gap-3">
        <Avatar imageUrl={imageUrl} label={account.label ?? account.address} size={96} />

        <div className="min-w-0 flex-1">
          <p className="label text-dim">Picture</p>

          {imageUrl ? (
            <>
              <p className="mt-1 text-[13px] leading-snug text-ink">Yours, on chain.</p>
              {asset ? (
                <Link
                  href={SOLSCAN(asset)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block font-mono text-[11px] text-muted underline-offset-2 hover:underline"
                >
                  {asset.slice(0, 4)}…{asset.slice(-4)}
                </Link>
              ) : null}
            </>
          ) : (
            <>
              <p className="mt-1 text-[13px] leading-snug text-ink">
                Your picture is an NFT you own.
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{price} USDC, once.</p>
            </>
          )}

          {error ? <p className="mt-1.5 text-[11px] leading-relaxed text-no">{error}</p> : null}
        </div>
      </div>

      {!imageUrl && canMint ? (
        <>
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void pick(file);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="btn btn-sm btn-primary mt-3 w-full disabled:opacity-60"
          >
            {LABEL[phase]}
          </button>
        </>
      ) : null}
    </section>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { Appearance } from "./Appearance";
import { useCdpReady } from "@/lib/cdp-status";
import { useWallet } from "@/lib/wallet";
import { ProfilePicture } from "./ProfilePicture";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

const SOLSCAN = (address: string) => `https://solscan.io/account/${address}`;

/**
 * Where the reader is, rather than what they hold.
 *
 * Portfolio answers "what is my money doing". This answers "who am I here, what does the
 * app know about me, and how do I leave", which is a different question and deserves a
 * full page: there are seven rows and one of them is destructive.
 *
 * The shape is the one every wallet app in Mobbin lands on: identity first, then the
 * wallet facts, then legal, then the destructive action alone at the bottom.
 */
export function AccountView() {
  const { account, disconnect } = useWallet();
  const cdpReady = useCdpReady();
  const [Cdp, setCdp] = useState<{
    email: ComponentType;
    out: ComponentType;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!cdpReady || Cdp) return;
    let alive = true;
    void import("./CdpAccountRows").then((mod) => {
      if (alive) setCdp(() => ({ email: mod.CdpAccountEmail, out: mod.CdpAccountSignOut }));
    });
    return () => {
      alive = false;
    };
  }, [cdpReady, Cdp]);

  if (!account) {
    return (
      <div className="px-4 pt-[calc(env(safe-area-inset-top)+28px)]">
        <h1 className="text-[19px] font-semibold tracking-tight">Account</h1>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Nothing is connected. The portfolio has the way in.
        </p>
        <Link href="/portfolio" className="btn btn-sm btn-secondary mt-4">
          Go to portfolio
        </Link>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(account.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+28px)]">
      <h1 className="text-[19px] font-semibold tracking-tight">Account</h1>

      <ProfilePicture />

      <section className="mt-3 rounded-md border border-line bg-surface p-3">
        {cdpReady && Cdp ? <Cdp.email /> : null}
        <p className="mt-0.5 font-mono text-[12px] text-muted">{short(account.address)}</p>
        <div className="mt-2 flex items-center gap-3 text-[11px]">
          <button type="button" onClick={() => void copy()} className="btn btn-xs btn-quiet">
            {copied ? "Copied" : "Copy address"}
          </button>
          <a
            href={SOLSCAN(account.address)}
            target="_blank"
            rel="noreferrer"
            className="btn btn-xs btn-quiet"
          >
            Solscan
          </a>
        </div>
      </section>

      <section className="mt-3 rounded-md border border-line bg-surface p-3">
        <p className="label text-dim">Appearance</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          Auto follows your phone. Light and dark are kept on this device.
        </p>
        <div className="mt-2">
          <Appearance />
        </div>
      </section>

      <section className="mt-3 rounded-md border border-line bg-surface">
        <div className="border-b border-line p-3">
          <p className="label text-dim">Funds</p>
          <p className="mt-1 text-[13px] leading-snug text-ink">Send USDC on Solana here.</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Solana only, or the money is gone. Cards and banks are not open yet.
          </p>
        </div>
        <div className="p-3">
          <p className="label text-dim">Legal</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            1. Asimov <strong>never</strong> holds your funds. <br></br>
            2. Markets <strong>can</strong> settle against you. <br></br>
            3. Transfers on Solana mainnet are <strong>irreversible</strong>. <br></br>
            4. Trading is <strong>unavailable</strong> from the United States and South Korea. <br></br>
          </p>
        </div>
      </section>

      <section className="mt-3">
        {cdpReady && Cdp ? (
          <Cdp.out />
        ) : (
          <button
            type="button"
            onClick={() => void disconnect()}
            className="btn btn-sm btn-secondary w-full text-no"
          >
            Disconnect
          </button>
        )}
        <Link
          href="/about"
          className="mt-2 block py-2 text-center text-[12px] text-dim transition-colors hover:text-ink"
        >
          About Asimov
        </Link>
      </section>
    </div>
  );
}

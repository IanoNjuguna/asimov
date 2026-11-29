"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { useCdpReady } from "@/lib/cdp-status";
import { useWallet } from "@/lib/wallet";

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

      <section className="mt-4 rounded-md border border-line bg-surface p-3">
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

      <section className="mt-3 rounded-md border border-line bg-surface">
        <div className="border-b border-line p-3">
          <p className="label text-dim">Wallet</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            {walletNote(cdpReady)}
          </p>
        </div>
        <div className="border-b border-line p-3">
          <p className="label text-dim">Funds</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Adding money from a card or a bank is not open yet. Send USDC on Solana to the
            address above and it lands in this wallet.
          </p>
        </div>
        <div className="p-3">
          <p className="label text-dim">Legal</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Asimov is a client for Jupiter&apos;s prediction venue and never holds your funds.
            Prices are probabilities, markets can settle against you, and transfers on Solana
            mainnet are irreversible. Trading is unavailable from the United States and South
            Korea because the venue blocks it.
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
      </section>
    </div>
  );
}

function walletNote(cdpReady: boolean): string {
  return cdpReady
    ? "Created for your email and held by Coinbase, who can sign while you are signed in. Export the key whenever you want it on your own device."
    : "An external wallet on this device. Asimov never sees the key and never signs for you.";
}

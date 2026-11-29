"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useWallet } from "@/lib/wallet";
import { useCdpReady } from "@/lib/cdp-status";
import { SignInModal } from "./SignInModal";

// Same reasoning as CdpGate: the sign-in hooks are a real payload, so they are fetched
// in an effect when the row is opened, never in the initial bundle, and never during a
// render Next is validating.
type SignInProps = { onDone?: () => void };

const emailLoginConfigured =
  process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET === "true" && Boolean(process.env.NEXT_PUBLIC_CDP_PROJECT_ID);

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

/** Any surface can ask for the picker instead of silently connecting the first wallet. */
export const WALLET_PICKER_EVENT = "asimov:open-wallet-picker";

export function openWalletPicker(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WALLET_PICKER_EVENT));
}

export function ConnectButton({ label = "Sign in" }: { label?: string }) {
  const { wallets, wallet, account, connecting, connect, disconnect } = useWallet();
  const cdpReady = useCdpReady();
  const emailLoginOn = emailLoginConfigured && cdpReady;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [SignIn, setSignIn] = useState<ComponentType<SignInProps> | null>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(WALLET_PICKER_EVENT, onOpen);
    return () => window.removeEventListener(WALLET_PICKER_EVENT, onOpen);
  }, []);

  // Landing links here with ?signin=1, so the CTA opens the picker instead of dropping the
  // reader on a page that looks logged out. Read off the location rather than useSearchParams
  // to keep this component out of a Suspense boundary, and deferred one microtask because a
  // synchronous setState in an effect body is the cascade the lint rule exists to prevent.
  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      if (new URLSearchParams(window.location.search).get("signin") === "1") setOpen(true);
    })();
  }, []);

  useEffect(() => {
    if (!emailLoginOn || !emailOpen || SignIn) return;
    let alive = true;
    void import("./CdpSignIn").then((mod) => {
      if (alive) setSignIn(() => mod.CdpSignIn);
    });
    return () => {
      alive = false;
    };
  }, [emailOpen, SignIn, emailLoginOn]);

  if (account) {
    return (
      <button
        type="button"
        onClick={() => void disconnect()}
        className="btn btn-sm btn-secondary text-muted"
      >
        {wallet?.name} · {short(account.address)}
      </button>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={connecting}
        className="btn btn-sm btn-secondary"
      >
        {connecting ? "Signing in" : label}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-line bg-raised p-1 shadow-xl">
          {emailLoginOn ? (
            <>
              {/* The email flow leaves the list rather than unfolding inside it: it is a
                  card with two questions in it, not a fifth row of a menu. */}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setEmailOpen(true);
                }}
                className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[13px] text-ink hover:bg-surface"
              >
                Continue with email
              </button>
              <div className="my-1 h-px bg-line" />
            </>
          ) : null}
          {wallets.length ? (
            wallets.map((w) => (
              <button
                key={w.name}
                type="button"
                onClick={async () => {
                  setError(null);
                  try {
                    await connect(w);
                    setOpen(false);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Connection failed.");
                  }
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] text-ink hover:bg-surface"
              >
                {w.name}
              </button>
            ))
          ) : (
            <p className="px-2.5 py-2 text-[12px] leading-relaxed text-muted">
              No Solana wallet found. Install one, then reload.
            </p>
          )}
          {error ? <p className="px-2.5 py-2 text-[11px] text-no">{error}</p> : null}
        </div>
      ) : null}

      <SignInModal open={emailOpen} onClose={() => setEmailOpen(false)} labelledBy="signin-title">
        {SignIn ? (
          <SignIn onDone={() => setEmailOpen(false)} />
        ) : (
          <p className="py-6 text-center text-[11px] text-dim">Loading.</p>
        )}
      </SignInModal>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { SignInModal } from "./SignInModal";
import { SignInPanel } from "./SignInPanel";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

/** Any surface can ask for the card instead of silently connecting the first wallet. */
export const WALLET_PICKER_EVENT = "asimov:open-wallet-picker";

export function openWalletPicker(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WALLET_PICKER_EVENT));
}

/**
 * One control, one card. There is no dropdown any more: the card holds both doors, so
 * signing in with an email and signing in with a wallet are the same first tap whatever
 * the reader has installed.
 */
export function ConnectButton({ label = "Sign in" }: { label?: string }) {
  const { wallet, account, connecting, disconnect } = useWallet();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(WALLET_PICKER_EVENT, onOpen);
    return () => window.removeEventListener(WALLET_PICKER_EVENT, onOpen);
  }, []);

  // Landing links here with ?signin=1, so the CTA opens the card instead of dropping the
  // reader on a page that looks logged out. Read off the location rather than
  // useSearchParams to keep this component out of a Suspense boundary, and deferred one
  // microtask because a synchronous setState in an effect body is the cascade the lint
  // rule exists to prevent.
  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      if (new URLSearchParams(window.location.search).get("signin") === "1") setOpen(true);
    })();
  }, []);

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
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={connecting}
        className="btn btn-sm btn-secondary"
      >
        {connecting ? "Signing in" : label}
      </button>

      <SignInModal open={open} onClose={() => setOpen(false)} labelledBy="signin-title">
        <SignInPanel onClose={() => setOpen(false)} />
      </SignInModal>
    </>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { useCdpReady } from "@/lib/cdp-status";
import { useWallet } from "@/lib/wallet";

/**
 * Signing in with an email already proves who you are, so asking the same reader to then
 * pick the wallet they just created is a second door for one room. When a CDP wallet
 * appears and nothing is connected, connect it.
 *
 * The `cdp:` feature is how the SDK marks its own wallet, so this stays a rule about one
 * wallet rather than a special case in the wallet layer. Once is enough: someone who
 * deliberately disconnects is not reconnected behind their back.
 */
const isCdpWallet = (features: Record<string, unknown>) => features["cdp:"] === true;

export function CdpAutoConnect() {
  const cdpReady = useCdpReady();
  const { wallets, account, connect } = useWallet();
  const tried = useRef(false);

  useEffect(() => {
    if (!cdpReady || account) return;
    const target = wallets.find((w) => isCdpWallet(w.features as Record<string, unknown>));
    if (!target || tried.current) return;
    tried.current = true;
    void connect(target).catch(() => {
      // Not signed in yet, or the wallet is not ready: leave the door open for a retry
      // when the registration changes.
      tried.current = false;
    });
  }, [cdpReady, wallets, account, connect]);

  return null;
}

"use client";

import { CDPHooksProvider } from "@coinbase/cdp-hooks";
import { useCdpSolanaStandardWallet } from "@coinbase/cdp-solana-standard-wallet";
import type { ReactNode } from "react";

const projectId = process.env.NEXT_PUBLIC_CDP_PROJECT_ID ?? "";

/**
 * Calling the hook is what registers a `CdpSolanaWallet` on the Wallet Standard app
 * registry. Nothing else in the app knows this component exists: `lib/wallet.tsx` is
 * already listening for `register`, so the embedded wallet shows up in the same list
 * as Phantom and is connected through the same `standard:connect` path.
 */
function SolanaWalletRegistrar() {
  useCdpSolanaStandardWallet();
  return null;
}

export default function CdpProvider({ children }: { children: ReactNode }) {
  return (
    <CDPHooksProvider config={{ projectId, solana: { createOnLogin: true } }}>
      <SolanaWalletRegistrar />
      {children}
    </CDPHooksProvider>
  );
}

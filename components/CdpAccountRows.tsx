"use client";

import { useCurrentUser, useSignOut } from "@coinbase/cdp-hooks";
import { useWallet } from "@/lib/wallet";

/**
 * The two rows that only exist when the wallet came from an email login.
 *
 * They are separate components because they live at opposite ends of the page: who you
 * are belongs at the top with the address, and the way out belongs alone at the bottom.
 * Both need the CDP provider, so AccountView loads this module once and places each.
 */
export function CdpAccountEmail() {
  const { currentUser } = useCurrentUser();
  const email = currentUser?.authenticationMethods?.email?.email ?? null;
  if (!email) return null;
  return <p className="text-[14px] leading-snug text-ink">{email}</p>;
}

export function CdpAccountSignOut() {
  const { signOut } = useSignOut();
  const { disconnect } = useWallet();
  return (
    <button
      type="button"
      onClick={() => {
        void signOut();
        void disconnect();
      }}
      className="btn btn-sm btn-secondary w-full text-no"
    >
      Sign out
    </button>
  );
}

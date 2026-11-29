"use client";

// One request per connected wallet, shared by the account tile and the picture row.
//
// Three states, and they are different: not asked yet (null), no picture, and a picture. The
// tile draws the wallet's letter until the answer arrives, so nothing jumps and nothing waits.

import { useCallback, useEffect, useState } from "react";

type Reply = {
  avatar: { asset: string; imageUrl: string } | null;
  canMint: boolean;
  priceMicro: string;
};

export type AvatarState = {
  imageUrl: string | null;
  asset: string | null;
  canMint: boolean;
  /** The price in USDC micro units, formatted for the button. */
  price: string;
  /** Re-asks, after a mint lands. */
  refresh: () => void;
  /** The mint wrote its own row; paint it without a second round trip. */
  adopt: (avatar: { imageUrl: string; asset: string }) => void;
};

export function useAvatar(wallet: string | null): AvatarState {
  const [reply, setReply] = useState<Reply | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!wallet) return;
    let alive = true;
    fetch(`/api/avatar?wallet=${wallet}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: Reply | null) => {
        if (alive && body) setReply(body);
      })
      .catch(() => {
        // A failed read leaves the letter tile, which is the state before this feature existed.
      });
    return () => {
      alive = false;
    };
  }, [wallet, round]);

  const refresh = useCallback(() => setRound((n) => n + 1), []);
  const adopt = useCallback(
    (avatar: { imageUrl: string; asset: string }) =>
      setReply((current) => (current ? { ...current, avatar } : current)),
    [],
  );

  const micro = Number(reply?.priceMicro ?? 0);

  return {
    imageUrl: reply?.avatar?.imageUrl ?? null,
    asset: reply?.avatar?.asset ?? null,
    canMint: reply?.canMint ?? false,
    price: `$${(micro / 1e6).toFixed(2)}`,
    refresh,
    adopt,
  };
}

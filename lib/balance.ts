"use client";

// The wallet's own money, and the reason the ticket can be honest about "Max".
//
// Two mints, because a sale settles in JUPUSD: a wallet paid out of a sale holds nothing in
// USDC, and reading USDC alone made a paid-out wallet look emptied. Both are read here, and both
// are spendable from the ticket.

import { useEffect, useState } from "react";
import { POSITIONS_CHANGED } from "@/lib/positions";
import { useWallet } from "@/lib/wallet";

export type Balances = { usdc: string; jupusd: string; sol: number };

/**
 * One read, three states.
 *
 * It used to be `Balances | null`, and that null covered "not read yet", "the wallet holds
 * nothing" and "the read failed" at once, so a failure removed the ticket's Max line and the
 * portfolio drew three zeros with no way to tell "you have nothing" from "we could not ask".
 */
export type WalletRead =
  | { status: "loading" }
  | { status: "ready"; balances: Balances }
  | { status: "error"; message: string };

const FAILED = "Could not read your wallet balance. Reload to try again.";

export function useBalances(): WalletRead {
  const { account } = useWallet();
  const [state, setState] = useState<{ owner: string; read: WalletRead } | null>(null);

  useEffect(() => {
    if (!account) return;
    const owner = account.address;
    let alive = true;

    const load = () => {
      void fetch(`/api/balance?owner=${owner}`)
        .then(async (res) => {
          const body = (await res.json().catch(() => null)) as
            | { usdc?: string; jupusd?: string; sol?: number; error?: string }
            | null;
          if (!alive) return;
          if (!res.ok || !body || body.error) {
            setState({ owner, read: { status: "error", message: body?.error ?? FAILED } });
            return;
          }
          setState({
            owner,
            read: {
              status: "ready",
              balances: {
                usdc: String(body.usdc ?? "0"),
                jupusd: String(body.jupusd ?? "0"),
                sol: Number(body.sol ?? 0),
              },
            },
          });
        })
        .catch(() => {
          if (alive) setState({ owner, read: { status: "error", message: FAILED } });
        });
    };

    load();
    // A refresh keeps the last figure on screen until the new one arrives: a balance that
    // blinks back to a skeleton on every window focus reads as a broken read.
    window.addEventListener("focus", load);
    window.addEventListener(POSITIONS_CHANGED, load);
    return () => {
      alive = false;
      window.removeEventListener("focus", load);
      window.removeEventListener(POSITIONS_CHANGED, load);
    };
  }, [account]);

  if (!account || !state || state.owner !== account.address) return { status: "loading" };
  return state.read;
}

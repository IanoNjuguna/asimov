"use client";

// What the wallet holds, as opposed to what it is holding in markets.
//
// The portfolio only ever drew the positions book, so a funded wallet on a screen with no
// open market rendered three zeros and read as "you have nothing". This is the other half
// of the answer, and it is one line because the number is not the screen's subject.

import { useBalances } from "@/lib/balance";
import { solAmount, usdcAmount } from "@/lib/format";

export function WalletBalance() {
  const read = useBalances();

  return (
    <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line pt-3">
      <p className="label text-dim">In your wallet</p>
      {read.status === "ready" ? (
        <p className="tnum font-mono text-[12px] text-ink">
          {usdcAmount(read.balances.usdc)} USDC
          {/* Both mints are spendable, and a wallet paid out of a sale holds JUPUSD rather than
              USDC, so the second figure appears only when it is there. Summing them into one
              number would label a JUPUSD balance as USDC. */}
          {Number(read.balances.jupusd) > 0 ? (
            <span className="text-dim"> · {usdcAmount(read.balances.jupusd)} JUPUSD</span>
          ) : null}
          <span className="text-dim"> · {solAmount(read.balances.sol)} SOL</span>
        </p>
      ) : read.status === "error" ? (
        <p className="max-w-[62%] text-right text-[11px] leading-relaxed text-muted">{read.message}</p>
      ) : (
        <span aria-hidden className="breathe inline-block h-[10px] w-[92px] bg-raised" />
      )}
    </div>
  );
}

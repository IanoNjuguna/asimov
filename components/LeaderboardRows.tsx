"use client";

import { useState } from "react";
import { WalletFills } from "@/components/WalletFills";
import { usd } from "@/lib/format";
import type { RankingRow } from "@/lib/leaderboard";

/**
 * The board's rows, and the sheet one of them opens.
 *
 * A row is the trader, so the whole row is the target. It used to be an anchor to Solscan, which
 * left the scanner one tap further from the thing the board is about: what the wallet did. The
 * address still goes to Solscan, from inside the sheet, where an address belongs.
 */

/** A base58 address is 44 characters and none of them mean anything to a reader. */
const short = (wallet: string) => `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;

/**
 * Volume, in the app's own currency format, with one exception: `usd()` rounds to whole dollars, so
 * a wallet that moved 17 cents would rank as "$0". A rank printed as zero next to "1 trade" reads
 * as a broken row, so anything under a dollar says so.
 */
const volume = (micro: string): string => {
  const n = Number(micro) / 1e6;
  return n > 0 && n < 1 ? "<$1" : usd(n);
};

export function LeaderboardRows({ rows }: { rows: RankingRow[] }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <ol className="mt-4 space-y-2">
        {rows.map((row, index) => (
          <li key={row.wallet}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpen(row.wallet)}
              className="row-press flex w-full items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 py-2.5 text-left active:bg-raised"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="tnum w-5 shrink-0 font-mono text-[11px] text-dim">{index + 1}</span>
                <span className="truncate font-mono text-[12px] text-ink">{short(row.wallet)}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="tnum block font-mono text-[13px] text-ink">{volume(row.usdMicro)}</span>
                <span className="tnum block text-[10px] text-dim">
                  {row.trades} {row.trades === 1 ? "trade" : "trades"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <WalletFills wallet={open} onClose={() => setOpen(null)} />
    </>
  );
}

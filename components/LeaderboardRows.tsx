"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { WalletFills } from "@/components/WalletFills";
import { usd } from "@/lib/format";
import type { RankingRow } from "@/lib/leaderboard";
import type { WalletProfit } from "@/lib/profit";

/**
 * The board's rows, and the sheet one of them opens.
 *
 * A row is the trader, so the whole row is the target. It used to be an anchor to Solscan, which
 * left the scanner one tap further from the thing the board is about: what the wallet did. The
 * address still goes to Solscan, from inside the sheet, where an address belongs.
 *
 * Two columns for one row: the rank number and what it is ranked by. Volume is money moved, profit
 * is money up, and a row says which in its second line rather than making the reader guess.
 */

type Row = RankingRow & { profit?: WalletProfit };

/** A base58 address is 44 characters and none of them mean anything to a reader. */
const short = (wallet: string) => `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;

/**
 * Money in the app's own format, with one exception: `usd()` rounds to whole dollars, so a wallet
 * that moved 17 cents would rank as "$0". A rank printed as zero next to "1 trade" reads as a broken
 * row, so anything under a dollar says so.
 */
const money = (micro: string): string => {
  const n = Number(micro) / 1e6;
  if (!Number.isFinite(n)) return "$0";
  const size = Math.abs(n) > 0 && Math.abs(n) < 1 ? "<$1" : usd(Math.abs(n));
  return n < 0 ? `-${size}` : size;
};

export function LeaderboardRows({
  rows,
  mode = "volume",
  avatars = {},
}: {
  rows: Row[];
  mode?: "volume" | "profit";
  /** Wallet to picture URL, read once on the server for the whole board. */
  avatars?: Record<string, string>;
}) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <ol className="mt-4 space-y-2">
        {rows.map((row, index) => {
          const up = Number(row.profit?.usdMicro ?? 0);
          const main = mode === "profit" && row.profit ? money(row.profit.usdMicro) : money(row.usdMicro);
          const sub =
            mode === "profit" && row.profit
              ? `${row.profit.open} open`
              : `${row.trades} ${row.trades === 1 ? "trade" : "trades"}`;

          return (
            <li key={row.wallet}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(row.wallet)}
                className="row-press flex w-full items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 py-2.5 text-left active:bg-raised"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="tnum w-5 shrink-0 font-mono text-[11px] text-dim">{index + 1}</span>
                  <Avatar imageUrl={avatars[row.wallet]} label={row.wallet} size={24} />
                  <span className="truncate font-mono text-[12px] text-ink">{short(row.wallet)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span
                    className={[
                      "tnum block font-mono text-[13px]",
                      // A loss is not shouted: the sign carries it, and the spot ink stays for odds.
                      mode === "profit" && up < 0 ? "text-muted" : "text-ink",
                    ].join(" ")}
                  >
                    {/* "<$1" already reads as a bound, so it takes no plus sign in front of it. */}
                    {mode === "profit" && up > 0 && main.startsWith("$") ? "+" : ""}
                    {main}
                  </span>
                  <span className="tnum block text-[10px] text-dim">{sub}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <WalletFills wallet={open} onClose={() => setOpen(null)} />
    </>
  );
}

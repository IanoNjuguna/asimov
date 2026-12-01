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
 * Two columns for one row: the rank number and what it is ranked by, which is the notional each
 * wallet moved. The second line is how many fills they moved it with, so a wallet with one large
 * trade and a wallet with forty small ones do not look identical.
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
  avatars = {},
}: {
  rows: Row[];
  /** Wallet to picture URL, read once on the server for the whole board. */
  avatars?: Record<string, string>;
}) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      {/* A bets board reads down a column: rank, who, how much, in that order, with the rows
          separated by a rule rather than boxed into cards. Boxing each row made every wallet a
          panel of its own and the column impossible to scan. */}
      <ol className="mt-4 divide-y divide-line/60 border-y border-line">
        {rows.map((row, index) => {
          const up = Number(row.profit?.usdMicro ?? 0);
          const main = money(row.profit?.usdMicro ?? row.usdMicro);
          const sub =
            row.profit !== undefined
              ? `${row.profit.open} open`
              : `${row.trades} ${row.trades === 1 ? "trade" : "trades"}`;

          return (
            <li key={row.wallet}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(row.wallet)}
                className="row-press flex w-full items-center gap-3 px-1 py-2.5 text-left active:bg-raised"
              >
                {/* The rank is a number, not a medal: the top three carry ink and the rest dim, which
                    is enough to read the order at a glance and cheap enough to keep on every row. */}
                <span
                  className={[
                    "tnum w-5 shrink-0 text-right font-mono text-[11px]",
                    index < 3 ? "text-ink" : "text-dim",
                  ].join(" ")}
                >
                  {index + 1}
                </span>

                <Avatar imageUrl={avatars[row.wallet]} label={row.wallet} size={48} />

                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[13px] text-ink">
                    {short(row.wallet)}
                  </span>
                  <span className="tnum mt-0.5 block text-[10px] text-dim">{sub}</span>
                </span>

                <span className="shrink-0 text-right">
                  <span
                    className={[
                      "tnum block font-mono text-[15px]",
                      // A loss is not shouted: the sign carries it, and the spot ink stays for odds.
                      up < 0 ? "text-muted" : "text-ink",
                    ].join(" ")}
                  >
                    {/* "<$1" already reads as a bound, so it takes no plus sign in front of it. */}
                    {up > 0 && main.startsWith("$") ? "+" : ""}
                    {main}
                  </span>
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

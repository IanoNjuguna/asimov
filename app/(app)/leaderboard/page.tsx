import type { Metadata } from "next";
import { connection } from "next/server";
import { AsimovMark } from "@/components/AsimovMark";
import { getLeaderboard } from "@/lib/leaderboard";
import { ensureTradesFresh } from "@/lib/trades";
import { usd } from "@/lib/format";

// Live: the board is read from the chain's own record of what happened, so it renders with data.
export const instant = false;

export const metadata: Metadata = {
  title: "Leaderboard · Asimov",
  description: "The wallets that moved the most on Solana's prediction markets, ranked from the venue's own fills.",
};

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

export default async function Leaderboard() {
  await connection();

  // The only writer for public.trades. It is windowed and capped, and it never throws: a venue that
  // cannot be reached leaves the stored board to render untouched.
  await ensureTradesFresh();

  const board = await getLeaderboard();

  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <h1 className="text-[19px] font-semibold tracking-tight">Leaderboard</h1>
      <p className="mt-1 text-[12px] leading-relaxed text-dim">
        Volume moved by each wallet, ranked from the fills on Solana.
      </p>

      {board.kind === "ready" && board.rows.length > 0 ? (
        <ol className="mt-4 space-y-2">
          {board.rows.map((row, index) => (
            <li key={row.wallet}>
              {/* The whole row is the target, not a four-character stub of an address: a reader
                  taps the trader, so the trader is the link. */}
              <a
                href={`https://solscan.io/account/${row.wallet}`}
                target="_blank"
                rel="noreferrer noopener"
                className="row-press flex items-center justify-between gap-3 border border-line rounded-md bg-surface px-3 py-2.5"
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
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-4 border border-line rounded-md bg-surface p-5">
          <AsimovMark className="h-14 w-14 text-dim/70" />
          <p className="mt-4 text-[14px] font-medium text-ink">
            {board.kind === "ready"
              ? "Nobody on the board yet"
              : board.kind === "unconfigured"
                ? "The board is not connected"
                : "The board could not be read"}
          </p>
          {/* An empty board says only that. The line that used to sit here explained the ranking
              and then said no market had been traded, which is the absence explaining itself. */}
          {board.kind === "ready" ? null : (
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              {board.kind === "unconfigured"
                ? "This build has no project configured, so there is nothing to rank. The numbers come back the moment it does."
                : board.note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

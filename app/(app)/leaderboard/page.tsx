import type { Metadata } from "next";
import { connection } from "next/server";
import { AsimovMark } from "@/components/AsimovMark";
import { LeaderboardRows } from "@/components/LeaderboardRows";
import { getLeaderboard } from "@/lib/leaderboard";
import { ensureTradesFresh } from "@/lib/trades";

// Live: the board is read from the chain's own record of what happened, so it renders with data.
export const instant = false;

export const metadata: Metadata = {
  title: "Leaderboard · Asimov",
  description: "The wallets that moved the most on Solana's prediction markets, ranked from the venue's own fills.",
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
        <LeaderboardRows rows={board.rows} />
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

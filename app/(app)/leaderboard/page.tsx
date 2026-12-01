import type { Metadata } from "next";
import { connection } from "next/server";
import { AsimovMark } from "@/components/AsimovMark";
import { LeaderboardRows } from "@/components/LeaderboardRows";
import { Masthead } from "@/components/Masthead";
import { TourButton } from "@/components/TourButton";
import { getAvatars } from "@/lib/avatar";
import { getLeaderboard } from "@/lib/leaderboard";
import { ensureTradesFresh } from "@/lib/trades";

// Live: the board is read from the chain's own record of what happened, so it renders with data.
export const instant = false;

export const metadata: Metadata = {
  title: "Leaderboard · Asimov",
  description:
    "Volume moved by each wallet, ranked from the fills on Solana's prediction markets.",
};

/**
 * One ranking, on the one number the fills can give without asking the venue for anything else: the
 * notional each wallet moved.
 *
 * It used to offer profit as a second ranking. Profit costs a position read per wallet and can only
 * see what is still open, so a wallet that bought, banked and walked away disappeared from a board
 * about wallets. Volume comes straight from the stored tape, which is every fill this app has seen,
 * and it ranks everyone who traded.
 */
export default async function Leaderboard() {
  await connection();

  // The only writer for public.trades. It is windowed and capped, and it never throws: a venue that
  // cannot be reached leaves the stored board to render untouched.
  await ensureTradesFresh();

  const board = await getLeaderboard();
  const rows = board.kind === "ready" ? board.rows : [];

  // One query for every picture on the board, so a row costs no chain call and a wallet without
  // one draws its first letter, which is what the board did before pictures existed.
  const avatars = Object.fromEntries(
    [...(await getAvatars(rows.map((row) => row.wallet)))].map(([wallet, avatar]) => [
      wallet,
      avatar.imageUrl,
    ]),
  );

  return (
    <div>
      <Masthead title="Board" actions={<TourButton />} />
      <div className="px-4 pt-4">
        <p className="text-[12px] leading-relaxed text-dim">
          Volume moved by each wallet, ranked from the fills.
        </p>

        {rows.length ? (
          <LeaderboardRows rows={rows} avatars={avatars} />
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
    </div>
  );
}

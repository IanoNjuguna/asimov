import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AsimovMark } from "@/components/AsimovMark";
import { LeaderboardRows } from "@/components/LeaderboardRows";
import { Masthead } from "@/components/Masthead";
import { TourButton } from "@/components/TourButton";
import { getAvatars } from "@/lib/avatar";
import { getLeaderboard, type RankingRow } from "@/lib/leaderboard";
import { profitFor } from "@/lib/profit";
import { ensureTradesFresh } from "@/lib/trades";

// Live: the board is read from the chain's own record of what happened, so it renders with data.
export const instant = false;

export const metadata: Metadata = {
  title: "Leaderboard · Asimov",
  description:
    "Wallets that are up more than $10 on positions they still hold, ranked by what they moved.",
};

/**
 * The floor a wallet has to clear to be on the board, in micro USD.
 *
 * A board is a claim about who is doing well. A list that includes the wallet down $757 teaches a
 * new reader that losing is normal and that the ranking does not mean anything, so the board only
 * shows wallets that are up.
 */
const MIN_PROFIT_MICRO = 10_000_000;

/**
 * How many wallets the board asks the venue about.
 *
 * A profit read is one `/positions` call per wallet, and `lib/jup` serialises calls, so this is the
 * difference between a board that fills in and one that stalls: twelve is a few seconds on a cold
 * minute and free afterwards, because the read is memoised for sixty seconds.
 */
const ASK = 12;

/**
 * One ranking on volume, and one gate on profit.
 *
 * Volume comes from the stored tape, which is every fill this app has seen, so it ranks everyone
 * who traded. Profit cannot: it is a read of open positions, so a wallet that bought, banked and
 * walked away has no profit to read and no place on a board of winners either.
 *
 * The gate is applied in volume order and the order is kept, so the loudest earner leads.
 */
async function Winners({ rows, avatars }: { rows: RankingRow[]; avatars: Record<string, string> }) {
  const asked = rows.slice(0, ASK);
  const priced = await Promise.all(
    asked.map(async (row) => ({ row, profit: await profitFor(row.wallet) })),
  );

  const winners = priced.filter(
    ({ profit }) => profit !== null && Number(profit.usdMicro) > MIN_PROFIT_MICRO,
  );

  if (!winners.length) {
    return (
      <p className="mt-4 rounded-md border border-line bg-surface p-4 text-[12px] leading-relaxed text-muted">
        No wallet on the tape is up more than $10 on the positions it still holds.
      </p>
    );
  }

  return (
    // Profit is the gate, not the number on the row: the board is ranked and read on volume, and a
    // row that showed profit under a sentence about volume would be two claims at once.
    <LeaderboardRows rows={winners.map(({ row }) => row)} avatars={avatars} />
  );
}

/** Rows standing in while the venue is asked: the shape of the answer, not a spinner. */
function PendingRows() {
  return (
    <div className="mt-4 space-y-2" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="breathe h-[70px] rounded-md border border-line bg-surface" />
      ))}
    </div>
  );
}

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
          <Suspense fallback={<PendingRows />}>
            <Winners rows={rows} avatars={avatars} />
          </Suspense>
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

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AsimovMark } from "@/components/AsimovMark";
import { LeaderboardRows } from "@/components/LeaderboardRows";
import { Masthead } from "@/components/Masthead";
import { TourButton } from "@/components/TourButton";
import { getAvatars } from "@/lib/avatar";
import { getLeaderboard, type RankingRow } from "@/lib/leaderboard";
import { profitFor, type WalletProfit } from "@/lib/profit";
import { ensureTradesFresh } from "@/lib/trades";

// Live: the board is read from the chain's own record of what happened, so it renders with data.
export const instant = false;

export const metadata: Metadata = {
  title: "Leaderboard · Asimov",
  description: "The wallets that made the most on Solana's prediction markets, ranked from the venue's own fills and position book.",
};

/**
 * How many wallets the profit tab asks the venue about.
 *
 * Each one is a `/positions` call and `lib/jup` serialises calls, so this is the difference between a
 * board that fills in and a board that stalls: ten is about three seconds on a cold minute and free
 * after that. It is also why the tab says what it ranks.
 */
const ENRICH = 10;

type Ranked = RankingRow & { profit: WalletProfit };

/**
 * The same board, ranked by what each wallet is actually up.
 *
 * Volume is the tape's own number and costs nothing. Profit is a second read, and a wallet with no
 * position left (bought, banked, walked away) is invisible to it, so this is a ranking of what is
 * still open. The line under the tabs says so rather than letting the reader assume otherwise.
 */
async function ProfitRows({ rows, avatars }: { rows: RankingRow[]; avatars: Record<string, string> }) {
  const asked = rows.slice(0, ENRICH);
  const enriched = await Promise.all(
    asked.map(async (row) => ({ row, profit: await profitFor(row.wallet) })),
  );

  const ranked: Ranked[] = enriched
    .flatMap(({ row, profit }) => (profit === null ? [] : [{ ...row, profit }]))
    // A wallet holding nothing has no profit to rank, and a "$0 / 0 open" row on a profit board is
    // noise: it is the absence of a position standing in as a result.
    .filter((row) => row.profit.open > 0 || row.profit.usdMicro !== "0")
    .sort((a, b) => Number(b.profit.usdMicro) - Number(a.profit.usdMicro));

  if (ranked.length === 0) {
    return (
      <p className="mt-4 rounded-md border border-line bg-surface p-4 text-[12px] leading-relaxed text-muted">
        The venue did not price any of these wallets, so there is no profit to rank.
      </p>
    );
  }

  return <LeaderboardRows rows={ranked} mode="profit" avatars={avatars} />;
}

/** Rows standing in while the venue is asked: the shape of the answer, not a spinner. */
function PendingRows() {
  return (
    <div className="mt-4 space-y-2" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="breathe h-[54px] rounded-md border border-line bg-surface" />
      ))}
    </div>
  );
}

const TABS = [
  { key: "volume", label: "Volume", href: "/leaderboard" },
  { key: "profit", label: "Profit", href: "/leaderboard?by=profit" },
] as const;

export default async function Leaderboard({
  searchParams,
}: {
  searchParams: Promise<{ by?: string }>;
}) {
  await connection();
  const { by } = await searchParams;
  const mode = by === "profit" ? "profit" : "volume";

  // The only writer for public.trades. It is windowed and capped, and it never throws: a venue that
  // cannot be reached leaves the stored board to render untouched.
  await ensureTradesFresh();

  const board = await getLeaderboard();
  const rows = board.kind === "ready" ? board.rows : [];
  const hasRows = rows.length > 0;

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
          {mode === "profit"
            ? "Profit on the positions each wallet still holds, after fees."
            : "Volume moved by each wallet, ranked from the fills on Solana."}
        </p>

      <div className="mt-3 flex items-center gap-2">
        {TABS.map((tab) => {
          const on = tab.key === mode;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={on}
              scroll={false}
              className={[
                "label flex h-8 items-center rounded-md border px-3",
                on ? "plate border-ink" : "border-line text-muted active:bg-surface",
              ].join(" ")}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {mode === "profit" && hasRows ? (
        <p className="mt-2 text-[10px] leading-relaxed text-dim">
          The {ENRICH} loudest wallets, on open positions. A wallet that already sold out is not on
          this list.
        </p>
      ) : null}

      {hasRows ? (
        mode === "profit" ? (
          <Suspense fallback={<PendingRows />}>
            <ProfitRows rows={rows} avatars={avatars} />
          </Suspense>
        ) : (
          <LeaderboardRows rows={rows} avatars={avatars} />
        )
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

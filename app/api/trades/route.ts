import { NextResponse } from "next/server";
import { MAX_STAKE_USD, MIN_STAKE_USD, fail, isPubkey, upstream } from "@/lib/api";
import { copyContext, positionsFor } from "@/lib/profit";
import { getWalletFills } from "@/lib/trades";

/**
 * The fills behind one row on the board, with what a copy of each would cost today.
 *
 * A wallet's own trades are public: the tape named the wallet, and the table is the app's own copy
 * of it. The read is server side because the service key never reaches the browser.
 *
 * The venue's position book is asked at the same time, for the two things the tape cannot give: the
 * market's name, and how much the same contracts cost at the current mark. A market the wallet no
 * longer holds answers no name and no size, so the sheet prints the id and prefills their notional
 * rather than inventing either.
 */
export async function GET(request: Request) {
  const wallet = new URL(request.url).searchParams.get("wallet");
  if (!isPubkey(wallet)) return fail("wallet is not a Solana address.");

  try {
    const [fills, positions] = await Promise.all([getWalletFills(wallet), positionsFor(wallet)]);
    const context = positions ? copyContext(positions) : null;

    return NextResponse.json({
      fills: fills.map((fill) => {
        const known = context?.get(fill.marketId) ?? null;
        const notional = Math.abs(Number(fill.usdMicro)) / 1e6;
        const wanted =
          known?.sizeUsd ?? (Number.isFinite(notional) && notional > 0 ? notional : MIN_STAKE_USD);
        const full = Math.round(wanted * 100) / 100;

        return {
          marketId: fill.marketId,
          side: fill.side,
          usdMicro: fill.usdMicro,
          at: fill.at,
          signature: fill.signature,
          // The event names the thing; the market name inside it is the second line, and is often
          // the only title the venue sends.
          title: known?.eventTitle ?? known?.marketTitle ?? null,
          subtitle:
            known?.marketTitle && known.marketTitle !== known.eventTitle ? known.marketTitle : null,
          // Clamped here so a ticket never opens on a number it would refuse. The money rule lives
          // in one place and the sheet prints what it is handed.
          copyUsd: Math.min(MAX_STAKE_USD, Math.max(MIN_STAKE_USD, full)),
          // Their size, unclamped, so the sheet can say "of $2.7K" instead of pretending $250 is the
          // whole position.
          fullUsd: full,
        };
      }),
    });
  } catch (e) {
    return upstream(e);
  }
}

import { NextResponse } from "next/server";
import { fail, isPubkey, upstream } from "@/lib/api";
import { getWalletFills } from "@/lib/trades";

/**
 * The fills behind one row on the board.
 *
 * A wallet's own trades are public: the tape named the wallet, and the table is the app's own copy
 * of it. The read is server side because the service key never reaches the browser, and because the
 * sheet only needs twenty rows.
 */
export async function GET(request: Request) {
  const wallet = new URL(request.url).searchParams.get("wallet");
  if (!isPubkey(wallet)) return fail("wallet is not a Solana address.");

  try {
    return NextResponse.json({ fills: await getWalletFills(wallet) });
  } catch (e) {
    return upstream(e);
  }
}

import { NextResponse } from "next/server";
import {
  fail,
  isPubkey,
  MAX_STAKE_USD,
  MIN_STAKE_USD,
  readJson,
  shortfall,
  upstream,
  venueCode,
} from "@/lib/api";
import { buildBuyOrder, getMarket, JUPUSD_MINT, USDC_MINT } from "@/lib/jup";
import { getBalances } from "@/lib/rpc";

// The API key never reaches the browser, so every order is built here.
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { ownerPubkey, marketId, side, amountUsd, mint } = body;
  if (!isPubkey(ownerPubkey)) return fail("ownerPubkey is not a Solana address.");
  if (typeof marketId !== "string" || !marketId.trim()) return fail("marketId is required.");
  if (side !== "yes" && side !== "no") return fail("side must be yes or no.");

  const amount = typeof amountUsd === "number" ? amountUsd : Number.parseFloat(String(amountUsd));
  if (!Number.isFinite(amount)) return fail("amountUsd is not a number.");
  if (amount < MIN_STAKE_USD) return fail(`Minimum order is $${MIN_STAKE_USD}.`);
  if (amount > MAX_STAKE_USD) return fail(`Per-order cap in this app is $${MAX_STAKE_USD}.`);

  const depositMint = mint === "JupUSD" ? JUPUSD_MINT : USDC_MINT;

  try {
    const order = await buildBuyOrder({
      ownerPubkey,
      marketId,
      isYes: side === "yes",
      amountUsd: amount,
      mint: depositMint,
    });
    if (!order.transaction || !order.execution?.context) {
      return fail("Jupiter built no transaction for that order.", 502);
    }
    return NextResponse.json({
      transaction: order.transaction,
      context: order.execution.context,
      orderPubkey: order.order.orderPubkey,
      positionPubkey: order.order.positionPubkey,
      contracts: order.order.contractsDecimal,
      costUsd: order.order.orderCostUsd,
      feeUsd: order.order.estimatedTotalFeeUsd,
    });
  } catch (e) {
    // A market that has already settled refuses the build with a depth message, because there is
    // no book to fill against: "Not enough shares available right now. Try again later." is true
    // and useless. Ask the market what it is and say that instead, since the reader's mistake was
    // tapping buy on something already decided.
    // The venue will not say which half of "cannot pay" it hit, so read the wallet and answer
    // with an amount. This is the refusal a first-time wallet actually meets, and the one where
    // "add USDC" was wrong half the time: fees are SOL, and a wallet can be rich in dollars and
    // unable to move them.
    const code = venueCode(e);
    if (code === "simulation_failed_unknown" || code === "INSUFFICIENT_FUNDS") {
      const held = await getBalances(ownerPubkey, [USDC_MINT, JUPUSD_MINT]).catch(() => null);
      if (held) {
        const usdHeld =
          (Number(held.amounts[USDC_MINT] ?? 0) + Number(held.amounts[JUPUSD_MINT] ?? 0)) / 1e6;
        const said = shortfall({ usdHeld, usdNeeded: amount, solHeld: held.sol });
        if (said) return fail(said, 409);
        // The wallet has enough of both and the venue still would not simulate the order. Saying
        // "add USDC" to a wallet holding forty-four dollars of it is the same class of lie as
        // saying it to one holding none: the reading is in hand, so the answer should use it.
        return fail(
          "Jupiter could not simulate this order, and this wallet already holds enough USDC and SOL for it. That is on their side: try again in a moment.",
          502,
        );
      }
    }

    // Only a thin-book refusal is ambiguous, and only it is worth a second upstream call: a market
    // that has settled answers "no shares" because there is nothing left to fill, and a reader who
    // tried to buy a decided market should be told it is decided. Every other code already has a
    // sentence of its own and does not need the market read.
    const market =
      code === "no_shares_available"
        ? await getMarket(marketId).catch(() => null)
        : null;
    if (market && market.status !== "open") {
      return fail(
        market.result
          ? `This market is closed and settled ${market.result.toUpperCase()}.`
          : "This market is closed.",
        409,
      );
    }
    return upstream(e);
  }
}

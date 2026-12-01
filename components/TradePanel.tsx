"use client";

import { useCallback, useMemo, useState } from "react";
import { ConnectButton, openWalletPicker } from "@/components/ConnectButton";
import { Sheet } from "@/components/Sheet";
import { TermsSheet } from "@/components/TermsSheet";
import { Tween } from "@/components/Tween";
import { useBalances } from "@/lib/balance";
import { cents, contractsFor, payoutFor, profitFor } from "@/lib/format";
import { acceptTerms, hasAcceptedTerms } from "@/lib/terms";
import { assertExecuted } from "@/lib/trade";
import { useWallet } from "@/lib/wallet";

// Signing for real only when the build says so: the venue is mainnet and the
// deposit is real USDC.
const TRADING_ENABLED = process.env.NEXT_PUBLIC_ALLOW_TRADING === "true";
const MIN_STAKE = 5;
/** Mirrors the per-order cap enforced in /api/order. */
const MAX_STAKE = 250;
const QUICK_STAKES = [5, 10, 25] as const;

type Phase = "idle" | "building" | "confirm" | "signing" | "placed";

type Built = {
  transaction: string;
  context: Record<string, unknown>;
  orderPubkey: string | null;
  contracts: string;
  costUsd: string;
  feeUsd: string;
};

const usd = (micro: string | undefined) => `$${(Number(micro ?? 0) / 1e6).toFixed(2)}`;

export function TradePanel({
  marketId,
  status,
  yesPrice,
  noPrice,
  initialSide = "yes",
  initialAmount,
  side: controlledSide,
  onSideChange,
}: {
  marketId: string;
  status: "open" | "closed" | "cancelled";
  yesPrice: number;
  noPrice: number;
  /** Set from the feed's Yes/No pill, so the tap lands on the side that was tapped. */
  initialSide?: "yes" | "no";
  /** Set from a copied fill, so the ticket opens on their size at today's price. */
  initialAmount?: number;
  /** Controlled by the trade bar, which shows the same two sides at the bottom of the page. */
  side?: "yes" | "no";
  onSideChange?: (side: "yes" | "no") => void;
}) {
  const { account, signTransaction } = useWallet();
  const read = useBalances();
  const [ownSide, setOwnSide] = useState<"yes" | "no">(initialSide);
  const side = controlledSide ?? ownSide;
  const setSide = onSideChange ?? setOwnSide;
  const [stake, setStake] = useState(() =>
    typeof initialAmount === "number" && Number.isFinite(initialAmount) && initialAmount > 0
      ? String(initialAmount)
      : "5",
  );
  /**
   * The ticket outlives the market it was drawn for: the page swaps outcomes in place, so this
   * component is re-rendered with a new market id rather than mounted fresh. Three values are
   * transient per market (the phase, the built order, the message) and must not cross the line
   * between two outcomes, while the stake and the chosen side are the reader's and stay.
   *
   * Stamping each value with the market it belongs to keeps both halves: a stamp that does not
   * match the market on screen reads as the resting value, and the stake survives the swap. A
   * keyed remount would reset all five and put the stake back to the default.
   *
   * Two of these blocks keyed to the same market id is also what duplicated them: React logged
   * "Encountered two children with the same key" and appended the new quote and ticket beside
   * the old ones. Keys are per sibling list, not per component, so any key added here has to be
   * distinct from its neighbours' rather than equal to the market id they share.
   */
  /** The first-trade gate, opened once and then answered by the browser. */
  const [termsOpen, setTermsOpen] = useState(false);
  const [phaseState, setPhaseState] = useState<{ for: string; value: Phase }>({
    for: marketId,
    value: "idle",
  });
  const [builtState, setBuiltState] = useState<{ for: string; value: Built | null }>({
    for: marketId,
    value: null,
  });
  const [messageState, setMessageState] = useState<{ for: string; value: string | null }>({
    for: marketId,
    value: null,
  });

  const phase = phaseState.for === marketId ? phaseState.value : "idle";
  const built = builtState.for === marketId ? builtState.value : null;
  const message = messageState.for === marketId ? messageState.value : null;

  const setPhase = useCallback(
    (value: Phase) => setPhaseState({ for: marketId, value }),
    [marketId],
  );
  const setBuilt = useCallback(
    (value: Built | null) => setBuiltState({ for: marketId, value }),
    [marketId],
  );
  const setMessage = useCallback(
    (value: string | null) => setMessageState({ for: marketId, value }),
    [marketId],
  );

  const price = side === "yes" ? yesPrice : noPrice;
  const amount = Number.parseFloat(stake) || 0;
  // USDC plus JUPUSD: a wallet paid out of a sale holds no USDC, and Max must still work.
  // The read is three states now, so "we could not ask" is not the same as "you have nothing":
  // an unread wallet leaves Max off the ticket rather than capping it at zero.
  const balanceUsd =
    read.status === "ready" ? (Number(read.balances.usdc) + Number(read.balances.jupusd)) / 1e6 : null;
  const shortOfFunds = balanceUsd !== null && amount > balanceUsd + 1e-9;
  const valid = amount >= MIN_STAKE && !shortOfFunds;

  const { contracts, payout, profit } = useMemo(
    () => ({
      contracts: contractsFor(amount, price),
      payout: payoutFor(amount, price),
      profit: profitFor(amount, price),
    }),
    [amount, price],
  );

  const review = useCallback(async () => {
    if (!account) return;
    setPhase("building");
    setMessage(null);
    try {
      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerPubkey: account.address, marketId, side, amountUsd: amount }),
      });
      const order = await res.json();
      if (!res.ok) throw new Error(order.error ?? "Could not build the order.");
      setBuilt({
        transaction: order.transaction,
        context: order.context,
        orderPubkey: order.orderPubkey ?? null,
        contracts: order.contracts,
        costUsd: order.costUsd,
        feeUsd: order.feeUsd,
      });
      setPhase("confirm");
    } catch (e) {
      setPhase("idle");
      setMessage(e instanceof Error ? e.message : "Could not build the order.");
    }
  }, [account, amount, marketId, side, setBuilt, setMessage, setPhase]);

  const place = useCallback(async () => {
    if (!built) return;
    setPhase("signing");
    setMessage("Waiting for your wallet to sign.");

    try {
      const signed = await signTransaction(built.transaction);
      setMessage("Submitting the signed order.");
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedTransaction: signed, context: built.context }),
      });
      const executed = await res.json();
      if (!res.ok) throw new Error(executed.error ?? "Jupiter rejected the submission.");
      const signature = assertExecuted(executed);

      setPhase("placed");
      setMessage(
        signature
          ? `With the keeper network. Signature ${signature.slice(0, 12)}…`
          : "With the keeper network. The position appears once a keeper fills it.",
      );

      if (built.orderPubkey) {
        for (let i = 0; i < 5; i += 1) {
          await new Promise((r) => setTimeout(r, 2500));
          const statusRes = await fetch(`/api/order-status?order=${built.orderPubkey}`);
          if (!statusRes.ok) break;
          const status = await statusRes.json();
          if (status?.status === "filled") {
            setMessage("Filled. The position is in your portfolio.");
            break;
          }
          if (status?.status === "failed") {
            setMessage("The keeper could not fill at your price. Nothing was taken.");
            break;
          }
        }
      }
    } catch (e) {
      setPhase("confirm");
      setMessage(e instanceof Error ? e.message : "The order did not go through.");
    }
  }, [built, signTransaction, setMessage, setPhase]);

  const primaryLabel = shortOfFunds
    ? `Balance is $${(balanceUsd ?? 0).toFixed(2)}`
    : !valid
      ? `Minimum $${MIN_STAKE}`
      : phase === "building"
        ? "Building"
        : phase === "placed"
          ? "Order placed"
          : "Review order";

  // A closed market still renders the panel: the price is real history, the controls are not.
  if (status !== "open") {
    return (
      <section id="ticket" className="mx-4 mt-5 scroll-mt-24 border border-line rounded-md bg-surface p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="label text-dim">trade</span>
          <ConnectButton />
        </div>
        <p className="border border-line rounded-md bg-canvas px-3 py-3 text-[12px] leading-relaxed text-muted">
          {status === "cancelled" ? "This market was cancelled." : "This market has closed."} Positions
          already held can be exited or claimed from the portfolio.
        </p>
      </section>
    );
  }

  return (
    <section id="ticket" className="mx-4 mt-5 scroll-mt-24 border border-line rounded-md bg-surface p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="label text-dim">trade</span>
        <ConnectButton />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(["yes", "no"] as const).map((s) => {
          const on = s === side;
          const p = s === "yes" ? yesPrice : noPrice;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSide(s);
                setPhase("idle");
                setBuilt(null);
              }}
              className={[
                "btn btn-sm w-full justify-between",
                on ? "btn-primary" : "btn-secondary",
              ].join(" ")}
            >
              <span>
                <span className="mr-1 label text-[9px] opacity-60">buy</span>
                {s}
              </span>
              <span className="tnum font-mono text-[13px] font-medium">{cents(p)}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-3 flex items-center gap-3 rounded-[10px] border border-line bg-canvas px-3 py-3">
        <span className="label text-muted">stake</span>
        <span className="text-[15px] text-dim">$</span>
        <input
          value={stake}
          onChange={(e) => {
            setStake(e.target.value.replace(/[^0-9.]/g, ""));
            setPhase("idle");
            setBuilt(null);
          }}
          inputMode="decimal"
          className="tnum min-w-0 flex-1 bg-transparent text-[19px] font-medium text-ink outline-none placeholder:text-dim"
          placeholder="5"
        />
        <span className="text-[11px] text-dim">USDC</span>
      </label>

      {/* One tap sizing: the number a person actually says out loud. */}
      <div className="mt-2 flex items-center gap-1.5">
        {QUICK_STAKES.map((v) => {
          const on = Math.abs(amount - v) < 0.005;
          return (
            <button
              key={v}
              type="button"
              onClick={() => {
                setStake(String(v));
                setPhase("idle");
                setBuilt(null);
              }}
              className={["btn btn-xs", on ? "btn-primary" : "btn-secondary"].join(" ")}
            >
              ${v}
            </button>
          );
        })}
        <button
          type="button"
          disabled={balanceUsd === null || balanceUsd < MIN_STAKE}
          onClick={() => {
            setStake(Math.min(balanceUsd ?? 0, MAX_STAKE).toFixed(2));
            setPhase("idle");
            setBuilt(null);
          }}
          className="btn btn-xs btn-secondary"
        >
          Max
        </button>
        <span className="tnum ml-auto text-[11px] text-dim">
          {balanceUsd === null ? "" : `Balance $${balanceUsd.toFixed(2)}`}
        </span>
      </div>

      <dl className="mt-3 space-y-1.5 px-1 text-[13px]">
        <div className="flex justify-between">
          <dt className="text-muted">Contracts</dt>
          <dd className="tnum font-mono text-ink">
            <Tween value={contracts} format={(n) => n.toFixed(2)} />
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Payout if {side.toUpperCase()}</dt>
          <dd className="tnum font-mono text-ink">
            $<Tween value={payout} format={(n) => n.toFixed(2)} />
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted">Profit</dt>
          <dd className={`tnum font-mono ${profit >= 0 ? "text-ink" : "text-dim"}`}>
            {profit >= 0 ? "+" : "-"}$<Tween value={Math.abs(profit)} format={(n) => n.toFixed(2)} />
          </dd>
        </div>
      </dl>

      <button
        type="button"
        disabled={!valid || phase === "building" || phase === "signing" || phase === "placed"}
        onClick={() => {
          if (!account) {
            openWalletPicker();
            return;
          }
          // The venue's terms belong in front of the first transaction, not in About: a reader
          // who has never placed a trade is the only one who needs to read them.
          if (!hasAcceptedTerms()) {
            setTermsOpen(true);
            return;
          }
          void review();
        }}
        className="btn btn-primary mt-3 w-full"
      >
        {primaryLabel}
      </button>

      <p className="mt-2 text-center text-[11px] leading-relaxed text-dim">
        {message ??
          "Fees apply on executed trades only. Positions pay $1 per contract at settlement."}
      </p>

      <TermsSheet
        open={termsOpen}
        onAccept={() => {
          acceptTerms();
          setTermsOpen(false);
          void review();
        }}
        onClose={() => setTermsOpen(false)}
      />

      {built ? (
        <Sheet
          open={phase === "confirm" || phase === "signing" || phase === "placed"}
          onClose={() => {
            setPhase("idle");
            setBuilt(null);
          }}
          dismissible={phase !== "signing"}
          labelledBy="trade-sheet"
        >

            {phase === "placed" ? (
              <>
                <p id="trade-sheet" className="label-lg text-ink">order placed</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{message}</p>
                <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-muted">{side.toUpperCase()} contracts</span>
                    <span className="tnum text-ink">{built.contracts}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Paid</span>
                    <span className="tnum text-ink">
                      {usd(built.costUsd)} + {usd(built.feeUsd)} fee
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhase("idle");
                    setBuilt(null);
                  }}
                  className="mt-4 w-full bg-ink py-2.5 label text-canvas rounded-md"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <p id="trade-sheet" className="label-lg text-ink">review order</p>
                <div className="mt-3 space-y-1.5 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-muted">Order</span>
                    <span className="text-ink">
                      {side.toUpperCase()} · {built.contracts} contracts
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Cost plus fees</span>
                    <span className="tnum text-ink">
                      {usd(built.costUsd)} + {usd(built.feeUsd)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Network</span>
                    <span className="text-ink">Solana mainnet · USDC</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    disabled={phase === "signing"}
                    onClick={() => {
                      setPhase("idle");
                      setBuilt(null);
                      setMessage(null);
                    }}
                    className="flex-1 border border-line rounded-md py-2.5 label text-muted disabled:opacity-40"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={!TRADING_ENABLED || phase === "signing"}
                    onClick={() => void place()}
                    className="flex-[2] bg-ink py-2.5 label text-canvas disabled:opacity-40 rounded-md"
                  >
                    {phase === "signing"
                      ? "Waiting for your wallet"
                      : TRADING_ENABLED
                        ? "Sign and place"
                        : "Trading disabled"}
                  </button>
                </div>

                {!TRADING_ENABLED ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-dim">
                    The order was built and priced; signing is gated behind
                    NEXT_PUBLIC_ALLOW_TRADING=true because this deposit is real USDC on mainnet.
                  </p>
                ) : null}
              </>
            )}
        </Sheet>
      ) : null}
    </section>
  );
}

"use client";

import { Appearance } from "./Appearance";
import { Sheet } from "./Sheet";

/**
 * The tour, on demand. The first-run pieces are deliberately quiet: a strip above the feed and
 * one sheet after sign-in. Someone who dismissed both, or who wants to check a number again,
 * needs a way back, so the masthead carries a question mark that replays all of it here.
 *
 * Four steps, one idea each, in the order a reader meets them. No animation, no illustration:
 * this app's argument is legible numbers, not pictures.
 */
const STEPS = [
  {
    title: "A price is a probability",
    body: "62% means the market thinks there is a 62% chance. Nothing here is a certainty, and the price moves as people trade.",
  },
  {
    title: "Each contract pays $1",
    body: "Buy Yes or No at the price you see. If you are right when the market settles, every contract pays one dollar. If not, it pays nothing.",
  },
  {
    title: "A little SOL for the fees",
    body: "Fees are paid in SOL, not USDC, and a wallet with no SOL cannot place an order however much USDC it holds. About 0.001 SOL covers dozens of orders and claims. The app never spends it for you, and your wallet signs every transaction.",
  },
  {
    title: "From 5 USDC, and your wallet signs",
    body: "The smallest order is 5 USDC. Asimov never holds your money and never signs for you: every order asks your wallet first.",
  },
];

export function TourSheet({
  open,
  step,
  onStep,
  onClose,
}: {
  open: boolean;
  step: number;
  onStep: (next: number) => void;
  onClose: () => void;
}) {
  const current = STEPS[Math.min(step, STEPS.length - 1)]!;
  const last = step >= STEPS.length - 1;

  return (
    <Sheet open={open} onClose={onClose} labelledBy="tour-title">
      <p className="label text-dim">
        How it works · {step + 1} of {STEPS.length}
      </p>
      <h2 id="tour-title" className="mt-1.5 text-[18px] font-semibold leading-snug text-ink">
        {current.title}
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">{current.body}</p>

      <div className="mt-4 flex items-center gap-1.5" aria-hidden>
        {STEPS.map((_, i) => (
          <span
            key={i}
            className={["h-[3px] w-6 rounded-[2px]", i === step ? "bg-signal" : "bg-line"].join(" ")}
          />
        ))}
      </div>

      <div className="mt-4 flex items-center gap-2">
        {step > 0 ? (
          <button type="button" onClick={() => onStep(step - 1)} className="btn btn-sm btn-quiet text-muted">
            Back
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => (last ? onClose() : onStep(step + 1))}
          className="btn btn-primary flex-1"
        >
          {last ? "Start trading" : "Next"}
        </button>
      </div>

      {/* Appearance lives here as well as on the account page, because the account page needs a
          wallet and a reader deciding whether this app is for them has not got one yet. */}
      <div className="mt-4 border-t border-line pt-3">
        <div className="flex items-baseline justify-between">
          <p className="label text-dim">Appearance</p>
          <p className="text-[10px] text-dim">auto follows your phone</p>
        </div>
        <div className="mt-2">
          <Appearance />
        </div>
      </div>
    </Sheet>
  );
}

"use client";

import { Sheet } from "@/components/Sheet";

/**
 * The four facts a first trade owes a reader, in front of the transaction rather than in About.
 *
 * The SOL line is here because a wallet with twenty dollars of USDC and no SOL cannot trade, and
 * that is the state a first-time wallet arrives in. Learning it from a refused order is worse
 * than learning it four seconds before the first order.
 *
 * Its own component so it can be photographed and read outside a signed-in wallet: the ticket only
 * exists for an account, and a gate that only exists where it can never be seen in a test is a gate
 * nobody checks.
 */
export function TermsSheet({
  open,
  onAccept,
  onClose,
}: {
  open: boolean;
  onAccept: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} labelledBy="terms-sheet">
      <p id="terms-sheet" className="label-lg text-ink">
        before your first trade
      </p>
      <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted">
        <li>
          Trades settle on Solana in USDC, priced and routed by Jupiter Prediction. This app never
          holds your money.
        </li>
        <li>Trading is not available from the United States or South Korea.</li>
        <li>
          The price can move between this quote and the fill. Each contract pays $1 if the outcome
          happens, and nothing if it does not.
        </li>
        <li>
          Network fees are paid in SOL, not USDC. Keep about 0.001 SOL in the wallet: that covers
          dozens of orders and claims, and this app never spends it. Opening the USDC account costs
          0.0015 SOL once, and it comes back if the account is ever closed.
        </li>
      </ul>
      <button type="button" onClick={onAccept} className="btn btn-primary mt-4 w-full">
        I understand
      </button>
      <p className="mt-2 text-center text-[11px] text-dim">This is asked once per browser.</p>
    </Sheet>
  );
}

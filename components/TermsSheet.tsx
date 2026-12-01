"use client";

import { Sheet } from "@/components/Sheet";

/**
 * The three facts a first trade owes a reader, in front of the transaction rather than in About.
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
      </ul>
      <button type="button" onClick={onAccept} className="btn btn-primary mt-4 w-full">
        I understand
      </button>
      <p className="mt-2 text-center text-[11px] text-dim">This is asked once per browser.</p>
    </Sheet>
  );
}

"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The sign-in dialog: one card, centred over the page it interrupts, the page blurred
 * behind it. Portalled to the body for the same reason `Sheet` is: the feed's header
 * carries a backdrop blur, and that becomes the containing block for anything fixed
 * inside it, so an overlay mounted where the button lives would open inside the header.
 *
 * The scrim is a button, not a div, so dismissing by tapping outside is also reachable
 * from a screen reader. Escape closes too. There is no ✕ on the card: the card is three
 * fields tall and the two ways out are already at the edges of the thumb's reach.
 */
export function SignInModal({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // The card owns the screen while it is up: a feed scrolling behind it makes a two-field
  // card feel like a panel someone left open.
  useEffect(() => {
    if (!open) return;
    const { style } = document.body;
    const before = style.overflow;
    style.overflow = "hidden";
    return () => {
      style.overflow = before;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-scrim-soft p-5 backdrop-blur-[10px]">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="card-in relative w-full max-w-[336px] border border-line bg-surface px-5 pb-5 pt-6"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

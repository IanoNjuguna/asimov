"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * One bottom sheet for the app: backdrop, grabber, safe-area padding, and an escape
 * hatch for the states that must not be dismissed with a stray thumb.
 *
 * Portalled to the body on purpose. The feed's header is sticky and carries
 * backdrop-blur, and a backdrop-filter ancestor becomes the containing block for fixed
 * descendants, so an inline overlay would open inside the header's box instead of at
 * the bottom edge of the screen.
 */
export function Sheet({
  open,
  onClose,
  dismissible = true,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  dismissible?: boolean;
  labelledBy?: string;
  children: ReactNode;
}) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          if (dismissible) onClose();
        }}
        className="backdrop-in absolute inset-0 bg-canvas/70"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="sheet-in absolute inset-x-0 bottom-0 mx-auto max-w-[520px] rounded-t-md border-t border-line bg-surface px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3"
      >
        <div className="mx-auto mb-3 h-[2px] w-10 bg-line" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

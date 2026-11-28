"use client";

import { useState } from "react";
import { Bell } from "@/components/icons/Bell";
import { Sheet } from "@/components/Sheet";

/**
 * The bell. There is no notification service behind it yet, so it says exactly that rather
 * than showing an empty list and implying one exists. When there is something to tell, this
 * is the place it lands: a followed market closing inside a day is the first candidate.
 */
export function NotificationsSheet() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Notifications"
        aria-haspopup="dialog"
        className="btn btn-icon btn-secondary text-muted"
      >
        <Bell className="h-[18px] w-[18px]" />
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} labelledBy="notifications-sheet">
        <p id="notifications-sheet" className="label-lg text-ink">
          notifications
        </p>

        <div className="mt-3 border border-line rounded-md bg-canvas px-3 py-4">
          <p className="text-[13px] leading-relaxed text-muted">
            Nothing yet. This is where a market you follow closing, or a position you hold
            settling, will show up.
          </p>
        </div>
      </Sheet>
    </>
  );
}

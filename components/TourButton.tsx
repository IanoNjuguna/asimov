"use client";

import { useState } from "react";
import { TourSheet } from "./TourSheet";

/**
 * The question mark in the masthead. Same 44px tile as the bell, the search and the filter, so
 * the row stays one height; the glyph is a real question mark rather than an icon from the set,
 * because the set has none and "help" needs no illustration.
 *
 * Replays the tour as many times as the reader wants, which is the point: dismissing a first-run
 * strip should never be the last chance to read it.
 */
export function TourButton() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  const start = () => {
    setStep(0);
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={start}
        aria-label="How Asimov works"
        className="btn btn-icon btn-secondary font-mono text-[15px] leading-none"
      >
        ?
      </button>
      <TourSheet open={open} step={step} onStep={setStep} onClose={() => setOpen(false)} />
    </>
  );
}

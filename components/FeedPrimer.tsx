"use client";

import { useEffect, useState } from "react";

const KEY = "asimov:primer";

/**
 * The one sentence this app cannot assume a reader knows: a price here is a probability.
 *
 * It sits above the feed on the first visit only, is dismissed with one tap, and is never
 * shown again. No carousel, no tour, no tooltip pointing at things, because the first screen
 * of a market app should be markets.
 */
export function FeedPrimer() {
  const [show, setShow] = useState(false);

  // Read after mount: the server cannot see localStorage, so rendering it on the server would
  // flash the strip at everyone and then remove it for people who dismissed it long ago.
  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      try {
        if (!window.localStorage.getItem(KEY)) setShow(true);
      } catch {
        // Storage blocked (private mode, hardened browser): the strip is not worth an error.
      }
    })();
  }, []);

  const dismiss = () => {
    setShow(false);
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      // Dismissed for this session only, which is the honest fallback.
    }
  };

  if (!show) return null;

  return (
    <div className="mx-4 mt-4 flex items-start gap-3 rounded-md border border-line bg-surface px-3 py-2.5">
      <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-muted">
        <span className="text-ink">A price is a probability.</span> 62% means the market thinks
        there is a 62% chance, and each contract pays $1 if it is right.
      </p>
      <button type="button" onClick={dismiss} className="btn btn-xs btn-quiet shrink-0 text-dim">
        Got it
      </button>
    </div>
  );
}

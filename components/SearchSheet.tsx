"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { EventThumb } from "@/components/EventThumb";
import { Sheet } from "@/components/Sheet";
import { cents } from "@/lib/format";
import type { FeedEvent } from "@/lib/jup";

/**
 * Search over every open market. Two characters to start, 250ms of quiet between
 * requests, and the in-flight request aborted when a newer keystroke arrives, so typing
 * does not become a queue of misses.
 */
export function SearchSheet() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FeedEvent[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const abort = useRef<AbortController | null>(null);

  const run = useCallback(async (q: string) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setState("loading");
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
      if (!res.ok) throw new Error("search failed");
      const data = (await res.json()) as { events: FeedEvent[] };
      setResults(data.events ?? []);
      setState("done");
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      setResults([]);
      setState("failed");
    }
  }, []);

  // Clearing on the keystroke, not in the effect: an effect that sets state
  // synchronously cascades a render for nothing.
  const onChange = (value: string) => {
    setQuery(value);
    if (value.trim().length < 2) {
      setResults([]);
      setState("idle");
    }
  };

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const id = window.setTimeout(() => void run(q), 250);
    return () => window.clearTimeout(id);
  }, [query, run]);

  useEffect(() => () => abort.current?.abort(), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search markets"
        className="flex h-9 w-9 items-center justify-center border border-line rounded-md text-muted active:bg-surface"
      >
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5L14 14" />
        </svg>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} labelledBy="search-sheet">
        <p id="search-sheet" className="label-lg text-ink">
          search
        </p>

        <input
          autoFocus
          value={query}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Team, ticker, question"
          inputMode="search"
          enterKeyHint="search"
          className="mt-3 w-full border border-line rounded-md bg-surface px-3 py-2.5 text-[15px] text-ink placeholder:text-dim focus:border-ink focus:outline-none"
        />

        <div className="mt-1 max-h-[60vh] overflow-y-auto">
          {state === "idle" ? (
            <p className="label py-6 text-dim">Two characters, then it searches every open market</p>
          ) : null}

          {state === "loading" && results.length === 0 ? (
            <p className="label py-6 text-dim">Searching</p>
          ) : null}

          {state === "failed" ? (
            <p className="label py-6 text-signal">Jupiter did not answer. Try again.</p>
          ) : null}

          {state === "done" && results.length === 0 ? (
            <p className="label py-6 text-dim">Nothing open matches that</p>
          ) : null}

          {results.map((event) => {
            const market = event.markets[0];
            if (!market) return null;
            return (
              <Link
                key={event.eventId}
                href={`/m/${market.marketId}`}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 border-b border-line py-3 active:bg-surface"
              >
                <EventThumb
                  src={event.metadata.imageUrl}
                  alt={event.metadata.title}
                  size={32}
                  className="border border-line rounded-md"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] leading-tight text-ink">
                    {event.metadata.title}
                  </span>
                  <span className="mt-1 block truncate font-mono text-[11px] text-dim">
                    {market.title}
                  </span>
                </span>
                <span className="tnum shrink-0 font-mono text-[13px] text-ink">
                  {cents(market.pricing.buyYesPriceUsd)}
                </span>
              </Link>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}

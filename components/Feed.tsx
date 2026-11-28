"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MarketRow } from "@/components/MarketRow";
import type { CategoryKey, FeedEvent } from "@/lib/jup";

/**
 * The server renders the first page; this appends the rest as the reader reaches the
 * end, which is how the list stops being forty events long. Pages are fetched a
 * viewport ahead so the join never shows as a stall.
 */
export function Feed({
  initial,
  hasNext: initialHasNext,
  nextStart,
  active,
  now,
}: {
  initial: FeedEvent[];
  hasNext: boolean;
  /** Where the next page begins upstream: the server page's length, not the rows shown. */
  nextStart: number;
  active: CategoryKey;
  now: number;
}) {
  const [events, setEvents] = useState(initial);
  const [hasNext, setHasNext] = useState(initialHasNext);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const busy = useRef(false);
  // Offset on the wire, not events.length: featured events are dropped from the list
  // but still occupy their place upstream, and a dedupe must not rewind the crawl.
  const offset = useRef(nextStart);

  const loadMore = useCallback(async () => {
    if (busy.current || !hasNext) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/feed?c=${active}&start=${offset.current}`, { cache: "no-store" });
      if (!res.ok) throw new Error("feed page failed");
      const page = (await res.json()) as { events: FeedEvent[]; hasNext: boolean; start: number };
      offset.current = page.start + page.events.length;
      setEvents((prev) => {
        const seen = new Set(prev.map((e) => e.eventId));
        return [...prev, ...page.events.filter((e) => !seen.has(e.eventId))];
      });
      setHasNext(page.hasNext);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [active, hasNext]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  return (
    <>
      <ul>
        {events.map((event, i) => (
          <li key={event.eventId}>
            <MarketRow event={event} index={i} now={now} />
          </li>
        ))}
      </ul>

      <div ref={sentinel} className="flex items-center justify-center px-4 py-6">
        {loading ? (
          <span className="label text-dim">Loading more markets</span>
        ) : failed ? (
          <button type="button" onClick={() => void loadMore()} className="label text-signal">
            Retry
          </button>
        ) : hasNext ? (
          <span className="label text-line">·</span>
        ) : (
          <span className="label text-dim">That is every open market right now</span>
        )}
      </div>
    </>
  );
}

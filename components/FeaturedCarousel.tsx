"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FeaturedCard } from "@/components/FeaturedCard";
import { Pause } from "@/components/icons/Pause";
import { Play } from "@/components/icons/Play";
import type { FeedEvent } from "@/lib/jup";

const ADVANCE_MS = 6000;

/**
 * A slideshow, with the etiquette that keeps it from being a billboard: cards are 88%
 * wide so the next one peeks (the pattern both Apple's App Store and Fi use, and it
 * tells you the count without moving), it advances every six seconds, and it stops for
 * reduced motion, a hidden tab, a carousel that has scrolled out of view, and any touch
 * on it. A pause control is there because moving content needs one.
 */
export function FeaturedCarousel({ events }: { events: FeedEvent[] }) {
  const scroller = useRef<HTMLUListElement | null>(null);
  const inView = useRef(true);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [reduce, setReduce] = useState(false);

  const step = useCallback(() => {
    const el = scroller.current;
    if (!el) return 1;
    const items = el.querySelectorAll("li");
    if (items.length < 2) return el.clientWidth || 1;
    return (
      items[1].getBoundingClientRect().left -
        items[0].getBoundingClientRect().left || 1
    );
  }, []);

  const goTo = useCallback(
    (index: number) => {
      const el = scroller.current;
      if (!el) return;
      el.scrollTo({ left: index * step(), behavior: "smooth" });
    },
    [step],
  );

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setActive(
      Math.max(
        0,
        Math.min(events.length - 1, Math.round(el.scrollLeft / step())),
      ),
    );
  }, [events.length, step]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        inView.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(m.matches);
    apply();
    m.addEventListener("change", apply);
    return () => m.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (events.length < 2 || paused || held || reduce) return;

    const id = window.setInterval(() => {
      if (document.hidden || !inView.current) return;
      goTo((active + 1) % events.length);
    }, ADVANCE_MS);

    return () => window.clearInterval(id);
  }, [active, events.length, goTo, held, paused, reduce]);

  if (!events.length) return null;
  if (events.length === 1) {
    return (
      <div className="mt-3">
        <FeaturedCard event={events[0]} className="mt-0" />
      </div>
    );
  }

  const stopped = paused || held;

  /* The strip is one indicator drawn by one function: the split index only decides which side of
     the pause control an event's pip lands on, so the two halves cannot drift apart. */
  const dot = (i: number) => (
    <button
      key={events[i].eventId}
      type="button"
      aria-label={`Featured ${i + 1} of ${events.length}`}
      aria-current={i === active}
      onClick={() => {
        setHeld(true);
        goTo(i);
      }}
      className={[
        "h-1.5 w-1.5 rounded-[2px] transition-colors",
        i === active ? "bg-signal" : "bg-line",
      ].join(" ")}
    />
  );
  const split = Math.ceil(events.length / 2);

  return (
    <div className="mt-3">
      <ul
        ref={scroller}
        onScroll={onScroll}
        onPointerDown={() => setHeld(true)}
        onWheel={() => setHeld(true)}
        className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-0.5"
      >
        {events.map((event) => (
          /* `flex` so the card fills the row's tallest height: a three-line title on one card
             must not leave its neighbours short with the price row floating mid-card. */
          <li key={event.eventId} className="flex w-[88%] shrink-0 snap-start">
            <FeaturedCard event={event} className="mt-0" />
          </li>
        ))}
      </ul>

      {/* Dots either side, pause in the middle. The gaps are 6px everywhere so the row still reads
          as one strip; only the control is wider, and it is a real button now rather than a quiet
          label, so it earns the interruption. With reduced motion there is nothing in the middle
          and the two halves close up into a single indicator. */}
      <div className="mt-2 flex items-center justify-center gap-1.5 px-4">
        <div className="flex items-center gap-1.5">
          {events.slice(0, split).map((_, i) => dot(i))}
        </div>

        {!reduce && (
          <button
            type="button"
            onClick={() => {
              setHeld(false);
              setPaused((v) => !v);
            }}
            aria-label={
              stopped
                ? "Resume the featured slideshow"
                : "Pause the featured slideshow"
            }
            className="btn btn-icon btn-xs btn-secondary mx-1"
          >
            {stopped ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        <div className="flex items-center gap-1.5">
          {events.slice(split).map((_, i) => dot(split + i))}
        </div>
      </div>
    </div>
  );
}

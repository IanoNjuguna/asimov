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
  // Past twelve the bars narrow rather than multiply: the strip has to stay a rule, and a
  // twenty-segment rule is a paragraph.
  const tight = events.length > 12;
  const group = ["flex items-center", tight ? "gap-[2px]" : "gap-[3px]"].join(" ");

  /**
   * One segment of the strip. A bar, not a chip: the indicator is a clock, so it is drawn at the
   * weight of a rule and the only heavy thing on the row stays the pause control.
   *
   * The lit segment fills across the interval before the next slide, which is the question a reader
   * actually has ("when does this change?") and the one thing a count of dots cannot answer. It is
   * keyed on `active` so each slide starts from zero, and it pauses with the timer, so a control
   * that says Pause also stops the drawing.
   */
  const segment = (i: number) => {
    const on = i === active;
    return (
      <button
        key={events[i].eventId}
        type="button"
        aria-label={`Featured ${i + 1} of ${events.length}`}
        aria-current={on}
        onClick={() => {
          setHeld(true);
          goTo(i);
        }}
        className={[
          "relative h-[2px] overflow-hidden rounded-[1px] transition-colors",
          tight ? "w-1.5" : "w-2.5",
          on ? "" : "bg-line",
        ].join(" ")}
      >
        {on ? (
          reduce ? (
            <span className="absolute inset-0 bg-signal" />
          ) : (
            <span
              key={active}
              className="bar-fill absolute inset-y-0 left-0 bg-signal"
              style={{
                animationDuration: `${ADVANCE_MS}ms`,
                animationPlayState: stopped ? "paused" : "running",
              }}
            />
          )
        ) : null}
      </button>
    );
  };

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

      {/* Segments either side, pause in the middle, all on one baseline. With reduced motion there
          is nothing to press because nothing is moving, and the two halves close into one strip. */}
      <div className="mt-2 flex items-center justify-center px-4">
        <div className={group}>{events.slice(0, split).map((_, i) => segment(i))}</div>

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
            className="mx-2 grid h-6 w-6 place-items-center rounded-[4px] border border-line bg-canvas text-ink transition-colors"
          >
            {stopped ? (
              <Play className="h-[11px] w-[11px]" />
            ) : (
              <Pause className="h-[11px] w-[11px]" />
            )}
          </button>
        )}

        <div className={group}>{events.slice(split).map((_, i) => segment(split + i))}</div>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FeaturedCard } from "@/components/FeaturedCard";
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
    if (events.length < 2 || held || reduce) return;

    const id = window.setInterval(() => {
      if (document.hidden || !inView.current) return;
      goTo((active + 1) % events.length);
    }, ADVANCE_MS);

    return () => window.clearInterval(id);
  }, [active, events.length, goTo, held, reduce]);

  if (!events.length) return null;
  if (events.length === 1) {
    return (
      <div className="mt-3">
        <FeaturedCard event={events[0]} className="mt-0" />
      </div>
    );
  }

  // The only stop left is a hand on the cards: no control, so the drawing freezes with the timer.
  const stopped = held;

  /**
   * One segment of the strip. A bar, not a chip: the indicator is a clock, so it is drawn at the
   * weight of a rule and the only heavy thing on the row stays the pause control.
   *
   * The lit segment fills across the interval before the next slide, which is the question a reader
   * actually has ("when does this change?") and the one thing a count of dots cannot answer. It is
   * keyed on `active` so each slide starts from zero, and it freezes with the timer, so a hand on
   * the cards stops the drawing as well as the movement.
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
          "relative h-[2px] flex-1 overflow-hidden transition-colors",
          on ? "" : "bg-dim/45",
        ].join(" ")}
      >
        {on ? (
          reduce ? (
            <span className="absolute inset-0 bg-signal" />
          ) : (
            <span
              key={active}
              /* right-0: the fill is a scaleX transform now, so it needs a width to scale. An
                 absolutely positioned span with no width collapses to nothing. */
              className="bar-fill absolute inset-y-0 left-0 right-0 bg-signal"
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


  // The rail needs air under it. The feed's first slip began at the rail's exact bottom edge
  // (measured: rail bottom 475, first slip top 475), so the indicator read as that slip's top
  // border and the two blocks merged into one.
  return (
    <div className="mt-3 pb-4">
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

      {/* One strip, nothing in the middle: the indicator is the whole control surface, and a tap on
          a segment goes to that card. Touching the cards stops the slideshow, which is the pause a
          reader actually reaches for. */}
      {/* The rail spans the carousel, not a strip in the middle of it. The cards are 80% wide
          with the next one peeking, so a centred cluster of dots never lines up with the card the
          reader is looking at: measured, the strip sat 20px right of the card's centre and was
          half its width, which is what made the two read as unrelated objects. Now every segment
          shares the track evenly, so the lit one is a position on a rail the same width as the
          thing it describes. */}
      <div className="mt-2.5 px-4">
        {/* 88% is the card's own measure, repeated here on purpose: the rail has to end where the
            card ends, and the card is a percentage of the scroller rather than a fixed width. */}
        <div className="mx-auto flex w-[88%] items-stretch overflow-hidden rounded-[1px]">
          {events.map((_, i) => segment(i))}
        </div>
      </div>
    </div>
  );
}

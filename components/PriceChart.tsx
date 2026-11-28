"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RANGES, type PricePoint, type Range } from "@/lib/history";

const W = 320;
const H = 104;
/** Gridlines across the plot, and the vertical rules of recorder paper behind them. */
const DIVISIONS = 3;
const PAPERS = 6;

/** The venue stamps points in SECONDS. Reading them as ms dates the axis to 1970. */
const day = (t: number) =>
  new Date(t * 1000).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }).toLowerCase();

/**
 * The market's own price history, drawn by hand in SVG: no charting dependency, no canvas.
 *
 * Drawn as a chart recorder rather than a modern chart. The line steps, because a prediction
 * price moves in ticks and a smoothed diagonal is a lie about how it got there. The fill is a
 * screen-printed hatch over recorder paper, because a flat printed pattern is what a 1970s
 * terminal plot looked like and a gradient is what every dashboard looks like now. The
 * current figure flies as a plate flag, the way a tape reader marks where it has got to.
 * Nothing glows and nothing rounds: square marker, butt caps, 1px rules.
 */
export function PriceChart({
  marketId,
  initial,
  initialRange = "1W",
}: {
  marketId: string;
  initial: PricePoint[];
  initialRange?: Range;
}) {
  const [range, setRange] = useState<Range>(initialRange);
  const [points, setPoints] = useState<PricePoint[]>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const draw = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    if (range === initialRange) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;

    // The state changes live inside the request, not in the effect body: an effect that
    // sets state synchronously cascades a render before the fetch has even left.
    void (async () => {
      setLoading(true);
      setFailed(false);
      try {
        const res = await fetch(`/api/history?id=${encodeURIComponent(marketId)}&range=${range}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("history failed");
        const data = (await res.json()) as { points: PricePoint[] };
        setPoints(data.points ?? []);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setFailed(true);
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [marketId, range, initialRange]);

  // The line draws itself once, unless the reader asked for less motion.
  useEffect(() => {
    const path = draw.current;
    if (!path) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const length = path.getTotalLength();
    path.style.strokeDasharray = `${length}`;
    path.style.strokeDashoffset = `${length}`;
    path.style.transition = "stroke-dashoffset 520ms ease-out";
    const frame = window.requestAnimationFrame(() => {
      path.style.strokeDashoffset = "0";
    });
    return () => window.cancelAnimationFrame(frame);
  }, [points]);

  const shape = useMemo(() => {
    if (points.length < 2) return null;
    const ts = points.map((p) => p.t);
    const ps = points.map((p) => p.p);
    const t0 = Math.min(...ts);
    const t1 = Math.max(...ts);
    const lo = Math.min(...ps);
    const hi = Math.max(...ps);
    // A flat series still needs a band to sit in, or it lands on the axis line.
    const span = hi - lo < 0.02 ? 0.02 : hi - lo;
    const dLo = lo - span * 0.1;
    const dHi = hi + span * 0.1;

    const x = (t: number) => 3 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 6);
    const y = (p: number) => H - ((p - dLo) / (dHi - dLo)) * H;

    // Step-after: every segment runs flat to the next timestamp, then jumps. That is how
    // the price actually arrived, and it is what a pen plotter drew.
    let step = `M${x(ts[0]).toFixed(2)} ${y(ps[0]).toFixed(2)}`;
    for (let i = 1; i < points.length; i += 1) {
      const px = x(ts[i]).toFixed(2);
      step += ` L${px} ${y(ps[i - 1]).toFixed(2)} L${px} ${y(ps[i]).toFixed(2)}`;
    }

    const area = `${step} L${(W - 3).toFixed(2)} ${H} L3 ${H} Z`;

    const grid = Array.from({ length: DIVISIONS + 1 }, (_, i) => y(dLo + ((dHi - dLo) * i) / DIVISIONS));

    return {
      step,
      area,
      grid,
      lo,
      hi,
      first: t0,
      lastT: t1,
      last: points[points.length - 1],
      lastY: y(points[points.length - 1].p),
    };
  }, [points]);

  return (
    <section className="mx-4 mt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="label text-dim">price history</h2>
        <div className="flex items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              aria-pressed={r === range}
              className={[
                "label flex h-6 min-w-6 items-center justify-center px-1.5 leading-none",
                r === range ? "plate" : "border border-line text-dim active:text-muted",
              ].join(" ")}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

<div className="relative mt-2 overflow-hidden rounded-md border border-line bg-canvas">
        {shape ? (
          <>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="block h-[104px] w-full"
              role="img"
              aria-label={`Yes price from ${Math.round(shape.lo * 100)} to ${Math.round(
                shape.hi * 100,
              )} cents over ${range}`}
            >
              <defs>
                <pattern id="plot-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="5" stroke="var(--color-line)" strokeWidth="1.4" />
                </pattern>
              </defs>

              {/* Vertical rules, faint: the paper the pen ran on. */}
              <g stroke="var(--color-line)" strokeWidth="1" opacity="0.35">
                {Array.from({ length: PAPERS - 1 }, (_, i) => {
                  const gx = 3 + ((i + 1) / PAPERS) * (W - 6);
                  return <line key={i} x1={gx} y1="0" x2={gx} y2={H} />;
                })}
              </g>

              <path d={shape.area} fill="url(#plot-hatch)" opacity="0.55" />

              <g stroke="var(--color-line)" strokeWidth="1" strokeDasharray="1 4">
                {shape.grid.map((gy, i) => (
                  <line key={i} x1="0" y1={gy} x2={W} y2={gy} />
                ))}
              </g>

              <path
                ref={draw}
                d={shape.step}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="butt"
                strokeLinejoin="miter"
                vectorEffect="non-scaling-stroke"
                className="text-ink"
              />

              {/* Square marker and a dashed drop to the axis: a plotter, not a glow. */}
              <line
                x1={W - 3}
                y1={shape.lastY}
                x2={W - 3}
                y2={H}
                stroke="var(--color-signal)"
                strokeWidth="1"
                strokeDasharray="2 3"
                vectorEffect="non-scaling-stroke"
              />
              <rect
                x={W - 6}
                y={shape.lastY - 3}
                width="6"
                height="6"
                fill="var(--color-signal)"
                stroke="var(--color-canvas)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* The current figure is a plate in the footer rather than a flag over the plot:
                pinned top-right it sat on the line itself, because a series that ends high
                ends where a top-right flag lives. */}
            <div className="label flex items-center justify-between border-t border-line px-2 py-1 text-dim">
              <span className="tnum font-mono">lo {Math.round(shape.lo * 100)}¢</span>
              <span className="tnum font-mono text-[9px]">
                {day(shape.first)} – {day(shape.lastT)}
              </span>
              <span className="plate tnum px-1.5 py-[3px] font-mono text-[10px] leading-none">
                {Math.round(shape.last.p * 100)}¢
              </span>
            </div>
          </>
        ) : (
          <p className="label px-2 py-8 text-center text-dim">
            {loading ? "loading history" : failed ? "the venue did not answer" : "no history for this market"}
          </p>
        )}
      </div>
    </section>
  );
}

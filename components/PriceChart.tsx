"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RANGES, type PricePoint, type Range } from "@/lib/history";

const W = 320;
const H = 96;

/**
 * The market's own price history, drawn by hand in SVG: no charting dependency, no canvas.
 * The series is the yes token, the last price is marked in the signal ink, and a range is a
 * fetch rather than a page load.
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
    const x = (t: number) => 3 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 6);
    const y = (p: number) => H - ((p - (lo - span * 0.1)) / (span * 1.2)) * H;

    const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.t).toFixed(2)} ${y(p.p).toFixed(2)}`).join(" ");
    const area = `${line} L${W - 3} ${H} L3 ${H} Z`;
    return { line, area, lo, hi, last: points[points.length - 1] };
  }, [points]);

  return (
    <section className="mx-4 mt-5">
      <div className="flex items-baseline justify-between">
        <h2 className="label text-dim">price history</h2>
        <div className="flex items-center gap-2">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              aria-pressed={r === range}
              className={[
                "label px-1 py-0.5",
                r === range ? "text-ink" : "text-dim active:text-muted",
              ].join(" ")}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-2 border border-line rounded-md bg-surface">
        {shape ? (
          <>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="block h-24 w-full"
              role="img"
              aria-label={`Yes price from ${Math.round(shape.lo * 100)} to ${Math.round(shape.hi * 100)} cents over ${range}`}
            >
              <path d={shape.area} fill="var(--color-signal)" opacity="0.045" />
              <path
                ref={draw}
                d={shape.line}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
                className="text-ink"
              />
              <circle cx={W - 3} cy={H - ((shape.last.p - (shape.lo - (shape.hi - shape.lo) * 0.1)) / ((shape.hi - shape.lo) * 1.2)) * H} r="2.5" fill="var(--color-signal)" />
            </svg>

            <div className="label flex justify-between border-t border-line/60 px-2 py-1 text-dim">
              <span>low {Math.round(shape.lo * 100)}¢</span>
              <span>high {Math.round(shape.hi * 100)}¢</span>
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

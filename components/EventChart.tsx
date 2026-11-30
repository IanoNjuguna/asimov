"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RANGES, bucketSeconds, type Range, type Series } from "@/lib/history";
import { chartLabel, layoutLabels } from "@/lib/chart";
import { micro, usd } from "@/lib/format";

const W = 320;
const H = 186;
/** Right gutter for the end labels: the only place a value is printed. */
const GUTTER = 92;
const PLOT = W - GUTTER;
const PANE_GAP = 12;
const LABEL_STEP = 12;
/** Half a line of 9px type, so a label parked at either end of a pane stays inside the plot. */
const LABEL_INSET = 8;
/** The venue's own poll rhythm, in seconds. Prices move on trades, not every second. */
const POLL_MS = 5000;

/**
 * Printed inks, one per series. These were two hues and two paper tones, and on a bucket ladder of
 * four or five lines the paper tones read as one line plus noise. Now it is four hues: the spot
 * orange leads, so the top line answers to the same ink as the headline number, and the paper's
 * own ink closes the ramp so one line always sits at full strength.
 */
const INKS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
];

type Pane = {
  top: number;
  height: number;
  min: number;
  max: number;
  lines: Series[];
  offset: number;
};

function shortTitle(title: string, max = 16) {
  return title.length > max ? `${title.slice(0, max - 1)}…` : title;
}

/**
 * Every outcome on its own line, the way the venue's own chart reads: a legend above, one
 * colour per line, the value printed at the end of that line and nowhere else.
 *
 * When the spread between the loudest and quietest outcome is wide, one scale turns the
 * quiet lines into a floor, so they get their own pane with their own scale rather than
 * being drawn as if they were flat.
 */
export function EventChart({
  eventId,
  initial,
  volume,
  initialRange = "1W",
}: {
  eventId: string;
  initial: Series[];
  volume: string | number | undefined;
  initialRange?: Range;
}) {
  const [range, setRange] = useState<Range>(initialRange);
  const [series, setSeries] = useState<Series[]>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The last successful poll: when it landed, and the mid it read for each outcome. */
  const [live, setLive] = useState<{ at: number; prices: Record<string, number> } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (range === initialRange) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;

    void (async () => {
      setLoading(true);
      setFailed(false);
      try {
        const res = await fetch(`/api/history?event=${encodeURIComponent(eventId)}&range=${range}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("history failed");
        const data = (await res.json()) as { series: Series[] };
        setSeries(data.series ?? []);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [eventId, range, initialRange]);

  // The history is a read, so the line would freeze the moment the page painted while the
  // price above it kept moving. One cached event read every five seconds keeps the tip honest;
  // the venue quotes its last history point at the mid, so a fresh mid belongs on the same line.
  useEffect(() => {
    let alive = true;

    const poll = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/prices?event=${encodeURIComponent(eventId)}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { at: number; prices: { marketId: string; p: number }[] };
        if (!alive) return;
        setLive((prev) => {
          const prices = { ...(prev?.prices ?? {}) };
          let changed = false;
          for (const quote of data.prices) {
            if (prices[quote.marketId] === quote.p) continue;
            prices[quote.marketId] = quote.p;
            changed = true;
          }
          // A poll that moved nothing is not an event: no render, and no scale jitter.
          return changed ? { at: data.at, prices } : prev;
        });
      } catch {
        // The next poll is five seconds away; a failed read is not worth a message.
      }
    };

    const id = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [eventId]);

  // Where the tip sits. Inside the current bucket the new price replaces that bucket's value and
  // the shape of the line holds; past it, the point is appended, so the line reaches the present.
  const drawn = useMemo<Series[]>(() => {
    if (!live) return series;
    const bucket = bucketSeconds(range);
    return series.map((line) => {
      const p = live.prices[line.marketId];
      const last = line.points[line.points.length - 1];
      if (p === undefined || !last || !Number.isFinite(p)) return line;
      if (Math.abs(p - last.p) < 1e-6) return line;

      const points = [...line.points];
      if (live.at - last.t < bucket) points[points.length - 1] = { t: last.t, p };
      else points.push({ t: live.at, p });
      return { ...line, value: p, points };
    });
  }, [series, live, range]);

  const panes = useMemo<Pane[]>(() => {
    if (drawn.length === 0) return [];
    const latest = drawn.map((s) => s.points[s.points.length - 1]?.p ?? 0);
    const spread = (Math.max(...latest) - Math.min(...latest)) * 100;
    const groups = spread > 25 && drawn.length > 1 ? [drawn.slice(0, 1), drawn.slice(1)] : [drawn];
    const big = groups.length === 1 ? H : Math.round(H * 0.6);
    const heights = groups.length === 1 ? [H] : [big, H - big - PANE_GAP];

    let y = 0;
    let offset = 0;
    return groups.map((lines, i) => {
      const values = lines.flatMap((l) => l.points.map((p) => p.p));
      const lo = Math.min(...values);
      const hi = Math.max(...values);
      const pad = Math.max(0.008, (hi - lo) * 0.14);
      const pane: Pane = {
        top: y,
        height: heights[i],
        min: lo - pad,
        max: hi + pad,
        lines,
        offset,
      };
      y += heights[i] + PANE_GAP;
      offset += lines.length;
      return pane;
    });
  }, [drawn]);

  const span = useMemo(() => {
    const ts = drawn.flatMap((s) => s.points.map((p) => p.t));
    if (ts.length < 2) return null;
    return { t0: Math.min(...ts), t1: Math.max(...ts) };
  }, [drawn]);

  const placeholder = !span || drawn.length === 0;

  return (
    <section className="mx-4 mt-5">
      {/* Legend: the name under the dot, the current price in the line's own ink. */}
      <ul className="flex flex-wrap items-start gap-x-4 gap-y-2">
        {drawn.map((line, i) => (
          <li key={line.marketId} className="flex min-w-0 items-start gap-1.5">
            <span
              className="mt-[3px] inline-block h-[6px] w-[6px] shrink-0 rounded-[2px]"
              style={{ background: INKS[i % INKS.length] }}
            />
            <span className="min-w-0">
              <span className="label block max-w-[86px] truncate text-dim">{shortTitle(line.title)}</span>
              <span className="tnum block font-mono text-[11px]" style={{ color: INKS[i % INKS.length] }}>
                {(line.points[line.points.length - 1]?.p ?? 0) > 0
                  ? `${Math.round((line.points[line.points.length - 1]?.p ?? 0) * 100)}%`
                  : "0%"}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <div className="relative mt-2 overflow-hidden border border-line rounded-md bg-canvas">
        {placeholder ? (
          <p className="label px-2 py-[54px] text-center text-dim">
            {loading ? "loading history" : failed ? "the venue did not answer" : "no history for these markets"}
          </p>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="block w-full"
            role="img"
            aria-label={`Yes price for ${drawn.map((s) => s.title).join(", ")} over ${range}`}
          >
            {panes.map((pane, pi) => {
              const y = (v: number) =>
                pane.top + pane.height - ((v - pane.min) / Math.max(0.0001, pane.max - pane.min)) * pane.height;

              return (
                <g key={pi}>
                  {/* Dashed rules only: the reader is comparing shapes, not reading an axis. */}
                  <g stroke="var(--color-line)" strokeWidth="1" strokeDasharray="1 4" opacity="0.75">
                    {[0.25, 0.5, 0.75].map((f) => (
                      <line key={f} x1="0" y1={pane.top + pane.height * f} x2={PLOT} y2={pane.top + pane.height * f} />
                    ))}
                  </g>

                  {pane.lines.map((line, li) => {
                    const ink = INKS[(pane.offset + li) % INKS.length];
                    const d = line.points
                      .map((point, idx) => {
                        const x = ((point.t - span.t0) / Math.max(1, span.t1 - span.t0)) * PLOT;
                        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)} ${y(point.p).toFixed(1)}`;
                      })
                      .join(" ");
                    const last = line.points[line.points.length - 1];
                    return (
                      <g key={line.marketId}>
                        <path
                          d={d}
                          fill="none"
                          stroke={ink}
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                        />
                        <rect
                          x={PLOT - 2}
                          y={y(last.p) - 2}
                          width="4"
                          height="4"
                          fill={ink}
                          shapeRendering="crispEdges"
                        />
                      </g>
                    );
                  })}

                  {/* End labels: the outcome's own name, laid out so no label leaves the plot. */}
                  {(() => {
                    const tops = pane.lines.map((line) => y(line.points[line.points.length - 1].p));
                    const placed = layoutLabels(
                      tops,
                      pane.top + LABEL_INSET,
                      pane.top + pane.height - LABEL_INSET,
                      LABEL_STEP,
                    );
                    return pane.lines.map((line, li) => {
                      const last = line.points[line.points.length - 1];
                      return (
                        <text
                          key={line.marketId}
                          x={PLOT + 8}
                          y={placed[li] + 3.5}
                          fill={INKS[(pane.offset + li) % INKS.length]}
                          fontSize="9"
                          style={{
                            fontFamily: "var(--font-label)",
                            textTransform: "uppercase",
                            letterSpacing: "0.08em",
                          }}
                        >
                          {chartLabel(line.title)} {Math.round(last.p * 100)}%
                        </text>
                      );
                    });
                  })()}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Volume and the range sit in the same block as the plot, as the venue does it. */}
      <div className="mt-2 flex items-center justify-between">
        <span className="label text-dim">{usd(micro(String(volume ?? "0")))} vol</span>
        <div className="flex items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              aria-pressed={r === range}
              className={["btn btn-xs px-1.5", r === range ? "btn-primary" : "btn-quiet text-dim"].join(" ")}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CrosshairMode,
  LineSeries,
  LineType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { RANGES, bucketSeconds, type Range, type Series } from "@/lib/history";
import { chartLabel } from "@/lib/chart";
import { micro, usd } from "@/lib/format";

/** The venue's own poll rhythm, in seconds. Prices move on trades, not every second. */
/** The narrowest price range the axis will show, in dollars: two percentage points. */
const MIN_PRICE_SPAN = 0.02;

/**
 * A price as a percentage a reader can tell apart.
 *
 * Whole numbers are right for a market that moves in points, and a lie at the bottom of the book: a
 * fifty-eight outcome event has two dozen candidates inside the first percent, and rounding them all
 * to "0%" says the venue prices them identically when it does not. Below one percent, one decimal.
 */
const asPct = (price: number): string => {
  if (!Number.isFinite(price)) return "\u2014";
  const pct = price * 100;
  return `${pct < 1 ? pct.toFixed(1) : Math.round(pct)}%`;
};

const POLL_MS = 5000;
const HEIGHT = 186;

/** Which ink each series takes, in the legend and on the plot. Pulled from the tokens, not hexes. */
const INK_TOKENS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4"] as const;

type Theme = {
  inks: string[];
  text: string;
  grid: string;
  crosshair: string;
};

/** Canvas cannot resolve a CSS variable, so the palette is read off the document once per theme. */
function readTheme(): Theme {
  const cs = getComputedStyle(document.documentElement);
  const value = (name: string) => cs.getPropertyValue(name).trim();
  return {
    inks: INK_TOKENS.map(value),
    text: value("--dim"),
    grid: value("--line"),
    crosshair: value("--muted"),
  };
}

/** The value in force at a moment: the last point at or before it. */
function lastAtOrBefore(points: { t: number; p: number }[], at: number): number | undefined {
  let found: number | undefined;
  for (const point of points) {
    if (point.t > at) break;
    found = point.p;
  }
  return found;
}

/**
 * Every outcome on its own line, drawn by TradingView's lightweight-charts rather than by hand.
 *
 * The hand-drawn version could plot a shape and nothing else: no crosshair, no axis, no way to ask
 * "what was this worth on Tuesday at ten". That is the difference between a picture of a price and
 * a chart, and it is the part a reader of a prediction market actually uses.
 *
 * What the library brings: a crosshair with a time label, a price scale in percent, a proper time
 * axis, touch behaviour that does not fight the page scroll, and a stepper line type that is the
 * honest shape for a price that jumps on trades.
 *
 * What it costs: it draws on canvas, so the inks come from `getComputedStyle` rather than from a
 * `var()` the DOM can resolve, and the palette has to be re-read when the printing changes. That is
 * the whole of the adaptation below.
 *
 * The legend stays ours: the name and the last value at the top, in the line's own ink, because
 * that is the one thing the library cannot know about.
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

  const host = useRef<HTMLDivElement | null>(null);
  // Whether the legend has more chips than fit. A row that scrolls with no sign that it scrolls
  // is indistinguishable from a row that ends: on a twelve-outcome event the reader saw four names
  // and concluded the chart drew four lines.
  const chart = useRef<IChartApi | null>(null);
  const lines = useRef<Map<string, ISeriesApi<"Line">>>(new Map());
  const theme = useRef<Theme | null>(null);
  const [tip, setTip] = useState<{
    /** Already clamped to the plot by the handler, so render never reads a ref. */
    left: number;
    y: number;
    at: string;
    rows: { title: string; ink: string; value: string }[];
  } | null>(null);

  // Which range the plot's data actually belongs to. A ref, not state: it describes what is drawn,
  // and a render that changed it would re-run the effect that sets it.
  const loaded = useRef<Range>(initialRange);

  useEffect(() => {
    // Compare against what is DRAWN, not against the range the page was painted with. The old check
    // compared against `initialRange`, so going 1W to 1M and back to 1W returned early and left the
    // 1M line under a 1W label: the button moved, the chart did not.
    if (range === loaded.current) return;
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
        loaded.current = range;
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

  // Inside the current bucket a fresh price replaces that bucket's value, so the shape holds; past
  // it the point is appended and the line reaches the present.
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

  // Only the first paint uses the placeholder. The node below is where the chart is created, once,
  // so unmounting it to show a message destroys the plot for good: the creation effect runs on
  // mount only. A range switch keeps the node and dims it instead.
  const placeholder = drawn.length === 0;

  // One chart for the life of the component. Recreating it on every data change would lose the
  // reader's zoom and make the crosshair stutter.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    theme.current = readTheme();
    const t = theme.current;
    // Copied for the cleanup: the lint rule is right that the ref may point elsewhere by then.
    const handles = lines.current;

    const created = createChart(el, {
      width: el.clientWidth,
      height: HEIGHT,
      layout: {
        background: { color: "transparent" },
        textColor: t.text,
        fontFamily: "var(--font-mono)",
        fontSize: 9,
        // Attribution lives in About, where the rest of the credits are.
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: t.grid, style: 3 },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: t.crosshair, width: 1, style: 2, labelBackgroundColor: t.text },
        horzLine: { visible: false, labelVisible: false },
      },
      // The page scrolls, the chart does not: a finger on a price is reading it, not panning.
      handleScroll: false,
      handleScale: false,
      localization: { priceFormatter: asPct },
    });
    chart.current = created;

    const observer = new ResizeObserver(() => {
      if (el.clientWidth > 0) created.applyOptions({ width: el.clientWidth });
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.current = null;
      handles.clear();
      created.remove();
    };
  }, []);

  // Series are rebuilt when the set of lines changes: a range switch replaces the data, an outcome
  // switching does not, and rebuilding on every tick would reset the crosshair.
  useEffect(() => {
    const created = chart.current;
    const t = theme.current;
    if (!created || !t) return;

    for (const [id, line] of lines.current) {
      if (drawn.some((s) => s.marketId === id)) continue;
      created.removeSeries(line);
      lines.current.delete(id);
    }

    drawn.forEach((line, index) => {
      const ink = t.inks[index % t.inks.length];
      let handle = lines.current.get(line.marketId);
      if (!handle) {
        handle = created.addSeries(LineSeries, {
          color: ink,
          lineWidth: 2,
          // A price that jumps on trades is a staircase, not a slope.
          lineType: LineType.WithSteps,
          priceLineVisible: false,
          lastValueVisible: true,
          crosshairMarkerVisible: true,
          crosshairMarkerRadius: 3,
          // Two percentage points, always. An outcome that sits at 0.05% and ticks to 0.1% has a
          // range of one twentieth of a point, and autoscaling to it drew a flat line along the
          // floor with a vertical cliff at the right edge: a chart that looks like a collapse when
          // nothing happened. A floor on the span keeps a flat price flat.
          autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } | null } | null) => {
            const info = original();
            if (!info?.priceRange) return info;
            const { minValue, maxValue } = info.priceRange;
            // A floor of two points is right for a market in the tens, and too wide for one at half a
            // cent: 0.05% pinned to the axis with 2% of headroom is a line the reader cannot see move.
            // The span follows the value down to a fifth of a point, and never goes below zero.
            const floor = Math.min(MIN_PRICE_SPAN, Math.max(maxValue * 4, 0.002));
            if (maxValue - minValue >= floor) return info;
            return {
              ...info,
              priceRange: { minValue, maxValue: Math.max(0, minValue) + floor },
            };
          },
        });
        lines.current.set(line.marketId, handle);
      } else {
        handle.applyOptions({ color: ink });
      }
      handle.setData(
        line.points.map((point) => ({ time: point.t as UTCTimestamp, value: point.p })),
      );
    });

    created.timeScale().fitContent();
  }, [drawn]);

  // A printing change is a palette change, and canvas has already resolved the old one.
  useEffect(() => {
    const apply = () => {
      const created = chart.current;
      if (!created) return;
      const t = readTheme();
      theme.current = t;
      created.applyOptions({
        layout: { textColor: t.text },
        grid: { horzLines: { color: t.grid } },
        crosshair: { vertLine: { color: t.crosshair, labelBackgroundColor: t.text } },
      });
      [...lines.current.values()].forEach((handle, index) =>
        handle.applyOptions({ color: t.inks[index % t.inks.length] }),
      );
    };

    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    const media = window.matchMedia("(prefers-color-scheme: light)");
    media.addEventListener("change", apply);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", apply);
    };
  }, []);

  // The tooltip the library does not ship: the date, then every line's value at that moment.
  useEffect(() => {
    const created = chart.current;
    if (!created) return;

    const onMove = (param: MouseEventParams<Time>) => {
      if (!param.point || !param.time) {
        setTip(null);
        return;
      }
      const rows: { title: string; ink: string; value: string }[] = [];
      const at = param.time as number;
      drawn.forEach((line, index) => {
        // Read from our own points rather than from the event: the venue timestamps two outcomes of
        // one event a few seconds apart, so an exact-time lookup found one line and dropped the
        // other. Carrying the last point at or before the crosshair shows both, which is the whole
        // reason to have a tooltip.
        const value = lastAtOrBefore(line.points, at);
        if (value === undefined) return;
        rows.push({
          title: chartLabel(line.title, 18),
          ink: theme.current?.inks[index % INK_TOKENS.length] ?? "currentColor",
          value: `${Math.round(value * 100)}%`,
        });
      });
      if (rows.length === 0) {
        setTip(null);
        return;
      }
      const width = host.current?.clientWidth ?? 320;
      setTip({
        left: Math.min(Math.max(param.point.x - 52, 4), Math.max(4, width - 116)),
        y: param.point.y,
        at: new Date((param.time as number) * 1000).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        rows,
      });
    };

    created.subscribeCrosshairMove(onMove);
    return () => created.unsubscribeCrosshairMove(onMove);
  }, [drawn]);

  const lastValues = useMemo(
    () =>
      drawn.map((line, index) => ({
        marketId: line.marketId,
        title: line.title,
        ink: `var(${INK_TOKENS[index % INK_TOKENS.length]})`,
        pct: asPct(line.points[line.points.length - 1]?.p ?? 0),
      })),
    [drawn],
  );

  return (
    <section className="mx-4 mt-5">
      {/* Legend: one line, looping, name and value side by side.
          It used to stack the value under the name in a 148px column, which was readable and
          cost ninety pixels of height on a four-outcome event: the chart it describes slid below
          the fold. A chip per outcome keeps the full name, keeps the ink, and costs one row. */}
      <div className="relative -mx-4 overflow-hidden">
        {/* The names loop. On a twelve-outcome event the legend is far wider than the phone, and a
            row that just stops reads as the whole field: the reader never learns there is a fourth
            name behind the edge. Same marquee as the category strip: two copies of the same list in
            one track, the second one hidden from a screen reader because it is the same names. */}
        <div className="marquee-track flex w-max gap-x-6 px-4">
          {[false, true].map((copy) => (
            <ul
              key={String(copy)}
              aria-hidden={copy || undefined}
              className="flex shrink-0 gap-x-4"
            >
              {lastValues.map((line) => (
                <li key={line.marketId} className="flex shrink-0 items-center gap-1.5">
                  <span
                    className="inline-block h-[6px] w-[6px] shrink-0 rounded-[2px]"
                    style={{ background: line.ink }}
                  />
                  <span className="label whitespace-nowrap text-muted" title={line.title}>
                    {chartLabel(line.title, 24)}
                  </span>
                  <span className="tnum font-mono text-[11px]" style={{ color: line.ink }}>
                    {line.pct}
                  </span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      <div className="relative mt-2 overflow-hidden rounded-md border border-line bg-canvas">
        {placeholder ? (
          <p className="label px-2 py-[54px] text-center text-dim">
            {loading ? "loading history" : failed ? "the venue did not answer" : "no history for these markets"}
          </p>
        ) : (
          <>
            <div
              ref={host}
              style={{ height: HEIGHT }}
              data-loading={loading || undefined}
              className={loading ? "opacity-30 transition-opacity" : undefined}
            />
            {/* A range switch is a read in flight: the old lines are still here, and the button has
                already moved. Dimmed and named, rather than deleted and redrawn. */}
            {loading ? (
              <span className="label pointer-events-none absolute inset-x-0 top-2 text-center text-dim">
                loading {range}
              </span>
            ) : null}
            {tip ? (
              <div
                className="pointer-events-none absolute z-10 min-w-[104px] rounded-md border border-line bg-surface/95 px-2 py-1.5 backdrop-blur"
                style={{ left: tip.left, top: 8 }}
              >
                <p className="label text-[9px] text-dim">{tip.at}</p>
                <ul className="mt-1 space-y-0.5">
                  {tip.rows.map((row) => (
                    <li key={row.title} className="flex items-baseline justify-between gap-2">
                      <span className="label text-[9px] text-muted">{row.title}</span>
                      <span className="tnum font-mono text-[11px]" style={{ color: row.ink }}>
                        {row.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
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

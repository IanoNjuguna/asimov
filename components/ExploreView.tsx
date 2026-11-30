"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Row = {
  marketId: string;
  category: string;
  title: string;
  description: string;
  images: string[];
  phase: "primary" | "secondary" | "resolved" | "cancelled";
  startTime: number;
  endTime: number;
  resolved: boolean;
  volumeUsdc: string;
  totalVolumeUsdc?: string;
  yesPrice?: string;
  createdByPartner?: boolean;
};

const pct = (price?: string) => {
  const n = Number(price);
  return Number.isFinite(n) ? `${Math.round(n * 100)}%` : "—";
};

// Panta takes one phase per request, so these are three reads rather than a client filter.
// Live first is the default because a resolved market at 0% or 100% answers nothing.
const TABS = [
  { key: "live", label: "Live", status: "primary" },
  { key: "all", label: "All", status: undefined },
  { key: "resolved", label: "Resolved", status: "resolved" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const when = (seconds: number) => {
  const date = new Date(seconds * 1000);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }).toUpperCase();
};

/**
 * Panta's thumbnails are full-size Cloudinary originals: one of them is 1.3 MB, which is a phone's
 * data budget spent on a 40px tile. Cloudinary takes transform segments in the path, so the URL is
 * rewritten to ask for a square at twice the tile's size, in whatever format the browser accepts.
 */
const thumb = (url: string) =>
  url.includes("/upload/")
    ? url.replace("/upload/", "/upload/w_160,h_160,c_fill,q_auto,f_auto/")
    : url;

/**
 * The other catalogue. Jupiter lists Polymarket and will never list a market made here, so
 * this screen and the feed are two different shelves and neither pretends to be the other.
 *
 * Rows carry a price because that is the whole premise of the app: a number that reads as a
 * probability. Panta's catalogue hands us yesPrice directly, so the number is theirs, not an
 * estimate of ours.
 */
export function ExploreView() {
  const [rows, setRows] = useState<Row[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("live");

  const load = useCallback(async (next?: string | null, which: TabKey = "live") => {
    setBusy(true);
    setError(null);
    try {
      const query = new URLSearchParams({ limit: "20" });
      const status = TABS.find((t) => t.key === which)?.status;
      if (status) query.set("status", status);
      if (next) query.set("cursor", next);

      // The app's own proxy buckets reads per minute, and a burst trips it. Honour its
      // Retry-After for one retry rather than guessing, then show the reason if it fails.
      let response = await fetch(`/api/markets/list?${query.toString()}`);
      if (response.status === 429) {
        const wait = Number(response.headers.get("retry-after") ?? "2");
        await new Promise((resolve) => setTimeout(resolve, Math.max(1, wait) * 1000));
        response = await fetch(`/api/markets/list?${query.toString()}`);
      }

      const data = (await response.json().catch(() => ({}))) as {
        items?: Row[];
        nextCursor?: string | null;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? `Catalogue answered ${response.status}.`);
      setRows((prev) => (next ? [...prev, ...(data.items ?? [])] : (data.items ?? [])));
      setCursor(data.nextCursor ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Catalogue unavailable.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    // Deferred by one microtask: `load` sets state before it awaits, and a synchronous
    // setState in an effect is exactly the cascade the lint rule exists to prevent.
    let alive = true;
    void (async () => {
      await Promise.resolve();
      if (alive) await load(null, tab);
    })();
    return () => {
      alive = false;
    };
  }, [load, tab]);

  // Panta names markets on the detail endpoint, not the list one, so the first answer arrives with
  // some rows unnamed. The proxy keeps filling those in and merges them on every read, so this asks
  // again on a short interval until the page is fully named. Six tries, then it leaves the row with
  // its category fallback rather than polling a catalogue forever.
  const unnamed = rows.length > 0 && rows.some((row) => !row.title);
  const attempts = useRef(0);
  useEffect(() => {
    if (!unnamed) return;
    const timer = setInterval(() => {
      if (attempts.current >= 6) {
        clearInterval(timer);
        return;
      }
      attempts.current += 1;
      void load(null, tab);
    }, 2_500);
    return () => clearInterval(timer);
  }, [unnamed, load, tab]);

  return (
    <div className="px-4 pt-4">
      <div className="flex items-center gap-1">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={[
              "btn btn-xs",
              tab === key ? "btn-secondary border-signal text-ink" : "btn-quiet text-dim",
            ].join(" ")}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 divide-y divide-line border-t border-line">
        {rows.map((row) => (
          <Link
            key={row.marketId}
            href={`/explore/${row.marketId}`}
            className="flex items-center gap-3 py-3 transition-colors hover:bg-raised/40"
          >
            {row.images?.[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumb(row.images[0])}
                alt=""
                loading="lazy"
                className="h-10 w-10 shrink-0 rounded-[4px] border border-line object-cover"
              />
            ) : (
              <span className="h-10 w-10 shrink-0 rounded-[4px] border border-line bg-raised" />
            )}

            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[13px] leading-snug text-ink">
                {row.title || row.description || `Untitled ${row.category} market`}
              </p>
              <p className="label mt-1 text-[9px] text-dim">
                {row.category} · {row.resolved ? "resolved" : row.phase} ·{" "}
                {row.resolved ? "settled" : `closes ${when(row.endTime)}`}
                {row.createdByPartner ? " · yours" : ""}
              </p>
            </div>

            <div className="text-right">
              <p className="tnum font-mono text-[14px] leading-none text-ink">{pct(row.yesPrice)}</p>
              <p className="label mt-1 text-[9px] text-dim">yes</p>
            </div>
          </Link>
        ))}

        {!rows.length && !busy && !error ? (
          <p className="py-6 text-[12px] leading-relaxed text-muted">
            Nothing here yet. The first market created in this deployment shows up on this screen.
          </p>
        ) : null}
      </div>

      {error ? <p className="mt-3 text-[11px] leading-relaxed text-no">{error}</p> : null}

      {cursor ? (
        <button
          type="button"
          onClick={() => void load(cursor, tab)}
          disabled={busy}
          className="btn btn-sm btn-secondary mt-4 w-full"
        >
          {busy ? "Loading" : "More"}
        </button>
      ) : null}
    </div>
  );
}

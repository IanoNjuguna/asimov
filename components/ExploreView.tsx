"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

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

  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="flex items-center justify-between">
        <h1 className="text-[19px] font-semibold tracking-tight">Explore</h1>
        <Link href="/create" className="btn btn-sm btn-primary">
          New market
        </Link>
      </div>

      <div className="mt-4 flex items-center gap-1">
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
          <article key={row.marketId} className="flex items-center gap-3 py-3">
            {row.images?.[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={row.images[0]}
                alt=""
                loading="lazy"
                className="h-10 w-10 shrink-0 rounded-[4px] border border-line object-cover"
              />
            ) : (
              <span className="h-10 w-10 shrink-0 rounded-[4px] border border-line bg-raised" />
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] leading-snug text-ink">
                {row.title || row.description || `${row.marketId.slice(0, 8)}…`}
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
          </article>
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

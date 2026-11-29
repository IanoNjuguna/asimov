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

  const load = useCallback(async (next?: string | null) => {
    setBusy(true);
    setError(null);
    try {
      const query = new URLSearchParams({ limit: "20" });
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
      if (alive) await load();
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="flex items-center justify-between">
        <h1 className="text-[19px] font-semibold tracking-tight">Explore</h1>
        <Link href="/create" className="btn btn-sm btn-primary">
          New market
        </Link>
      </div>

      <p className="mt-2 text-[12px] leading-relaxed text-muted">
        Markets created on Panta. Trading these from Asimov comes next; today the catalogue is
        read-only, and the price next to each one is Panta&apos;s.
      </p>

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
          onClick={() => void load(cursor)}
          disabled={busy}
          className="btn btn-sm btn-secondary mt-4 w-full"
        >
          {busy ? "Loading" : "More"}
        </button>
      ) : null}
    </div>
  );
}

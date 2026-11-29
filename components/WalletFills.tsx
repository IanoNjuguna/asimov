"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { ago, usd } from "@/lib/format";
import type { WalletFill } from "@/lib/trades";

/**
 * One wallet's fills, in a sheet over the board.
 *
 * The board says how much a wallet moved; this says what it actually bought, which market, on which
 * side, and when. Every row is one tap from that market with the side already chosen, because the
 * copy that works is a new order at today's price signed by the reader, never a replay of a fill.
 */

type Read = { wallet: string; fills: WalletFill[] } | { wallet: string; error: string };

const short = (wallet: string) => `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;

/** Fills are small, so whole dollars would print $5 for $4.72. Above a thousand, cents are noise. */
function money(micro: string): string {
  const value = Math.abs(Number(micro)) / 1e6;
  if (!Number.isFinite(value)) return "$0";
  return value >= 1000 ? usd(value) : `$${value.toFixed(2)}`;
}

/** The sign on the tape is the direction of the money: negative is what the wallet paid. */
const bought = (micro: string) => micro.trim().startsWith("-");

export function WalletFills({ wallet, onClose }: { wallet: string | null; onClose: () => void }) {
  const [result, setResult] = useState<Read | null>(null);

  useEffect(() => {
    if (!wallet) return;
    let alive = true;

    fetch(`/api/trades?wallet=${encodeURIComponent(wallet)}`)
      .then(async (res) => {
        const body: unknown = await res.json().catch(() => null);
        if (!alive) return;
        if (!res.ok) {
          const said =
            typeof body === "object" && body !== null && typeof (body as { error?: unknown }).error === "string"
              ? (body as { error: string }).error
              : `The fills answered ${res.status}.`;
          setResult({ wallet, error: said });
          return;
        }
        const fills = (body as { fills?: unknown })?.fills;
        setResult({ wallet, fills: Array.isArray(fills) ? (fills as WalletFill[]) : [] });
      })
      .catch(() => {
        // A transport failure is not "no fills": the two read the same and mean opposite things.
        if (alive) setResult({ wallet, error: "The fills could not be read." });
      });

    return () => {
      alive = false;
    };
  }, [wallet]);

  // Derived, not reset in the effect: a stale wallet's rows must never paint under a new address.
  const current = wallet && result && result.wallet === wallet ? result : null;

  return (
    <Sheet open={wallet !== null} onClose={onClose} labelledBy="fills-title">
      {wallet ? (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="fills-title" className="truncate font-mono text-[13px] text-ink">
              {short(wallet)}
            </h2>
            <a
              href={`https://solscan.io/account/${wallet}`}
              target="_blank"
              rel="noreferrer noopener"
              className="label shrink-0 text-dim active:text-ink"
            >
              solscan
            </a>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Tap a fill to take the same side. You pay today&rsquo;s price, not theirs.
          </p>

          {current === null ? (
            <p className="label mt-4 text-dim">Reading fills</p>
          ) : "error" in current ? (
            <p className="mt-4 text-[12px] leading-relaxed text-muted">{current.error}</p>
          ) : current.fills.length === 0 ? (
            <p className="mt-4 text-[12px] leading-relaxed text-muted">
              No fills stored for this wallet yet.
            </p>
          ) : (
            <ul className="mt-3 max-h-[52vh] overflow-y-auto overscroll-contain border-t border-line">
              {current.fills.map((fill, i) => (
                <li key={`${fill.marketId}-${fill.at}-${i}`}>
                  <Link
                    href={`/m/${fill.marketId}?side=${fill.side}`}
                    onClick={onClose}
                    className="row-press flex items-center gap-3 border-b border-line py-2.5"
                  >
                    <span
                      className={[
                        "label flex h-7 w-11 shrink-0 items-center justify-center",
                        fill.side === "yes"
                          ? "rounded-md bg-ink text-canvas"
                          : "rounded-md border border-line text-muted",
                      ].join(" ")}
                    >
                      {fill.side === "yes" ? "Yes" : "No"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[12px] text-ink">{fill.marketId}</span>
                      <span className="mt-0.5 block text-[10px] uppercase tracking-[0.08em] text-dim">
                        {bought(fill.usdMicro) ? "bought" : "sold"} · {ago(Date.parse(fill.at) / 1000)}
                      </span>
                    </span>
                    <span className="tnum shrink-0 font-mono text-[13px] text-ink">{money(fill.usdMicro)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </Sheet>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { ago, usd } from "@/lib/format";

/**
 * One wallet's fills, in a sheet over the board.
 *
 * The board says how much a wallet moved; this says what it actually bought, which market, on which
 * side, and when. Every row opens that market with the side chosen AND the size already in the
 * ticket, because the copy that works is a new order at today's price signed by the reader, never a
 * replay of their fill.
 */

/** A fill as the route returns it: the tape's row, plus the name and what a copy costs today. */
type Fill = {
  marketId: string;
  side: "yes" | "no";
  /** Signed micro USD: negative when the wallet paid, which is every buy. */
  usdMicro: string;
  at: string;
  signature: string | null;
  title: string | null;
  /** The market name inside the event, when it says something the event's title does not. */
  subtitle: string | null;
  /** Same contracts at the current mark, already clamped to the ticket's own limits. */
  copyUsd: number;
  /** The same contracts unclamped, so a copy that the cap cuts can say what it is cutting. */
  fullUsd: number;
};

/** `hidden` is fills the venue says are no longer tradeable: kept as a count so the sheet can say so. */
type Read = { wallet: string; fills: Fill[]; hidden: number } | { wallet: string; error: string };

const short = (wallet: string) => `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;

/** Fills are small, so whole dollars would print $5 for $4.72. Above a thousand, cents are noise. */
function dollars(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$5";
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
        const hidden = (body as { hidden?: unknown })?.hidden;
        setResult({
          wallet,
          fills: Array.isArray(fills) ? (fills as Fill[]) : [],
          hidden: typeof hidden === "number" && hidden > 0 ? hidden : 0,
        });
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
            Tap a fill to take their side at today&rsquo;s price, sized to their position.
          </p>

          {current === null ? (
            <p className="label mt-4 text-dim">Reading fills</p>
          ) : "error" in current ? (
            <p className="mt-4 text-[12px] leading-relaxed text-muted">{current.error}</p>
          ) : current.fills.length === 0 ? (
            <p className="mt-4 text-[12px] leading-relaxed text-muted">
              {current.hidden > 0
                ? "Everything this wallet bought has closed, so there is nothing left to copy."
                : "No fills stored for this wallet yet."}
            </p>
          ) : (
            <ul className="mt-3 max-h-[52vh] overflow-y-auto overscroll-contain border-t border-line">
              {current.fills.map((fill, i) => {
                const capped = fill.fullUsd > fill.copyUsd + 0.5;
                return (
                  <li key={`${fill.marketId}-${fill.at}-${i}`}>
                    {/* The whole row is still the target, because a thumb aims at a row. The Copy
                        control is the visible half: a reader should not have to guess that a line
                        of text opens a ticket. It is a span, not a nested link, so one tap has one
                        destination. */}
                    <Link
                      href={`/m/${fill.marketId}?side=${fill.side}&size=${fill.copyUsd}`}
                      onClick={onClose}
                      aria-label={`Copy ${fill.title ?? fill.marketId} on the ${fill.side} side for ${dollars(fill.copyUsd)}`}
                      className="row-press block border-b border-line py-2.5"
                    >
                      <span className="flex items-center gap-3">
                        {/* The side is a label, not a control: it stopped wearing the solid plate the
                            moment the Copy control on the right became the thing to press. */}
                        <span
                          className={[
                            "label flex h-7 w-11 shrink-0 items-center justify-center rounded-md border border-line",
                            fill.side === "yes" ? "text-ink" : "text-muted",
                          ].join(" ")}
                        >
                          {fill.side === "yes" ? "Yes" : "No"}
                        </span>
                        <span
                          className={[
                            "min-w-0 flex-1 truncate text-[12px]",
                            fill.title ? "text-ink" : "font-mono text-muted",
                          ].join(" ")}
                        >
                          {fill.title ?? fill.marketId}
                        </span>
                        <span className="btn btn-xs btn-signal shrink-0">Copy</span>
                      </span>
                      <span className="mt-1 flex items-baseline justify-between gap-3 pl-[3.5rem]">
                        <span className="truncate text-[10px] uppercase tracking-[0.08em] text-dim">
                          {bought(fill.usdMicro) ? "bought" : "sold"} · {ago(Date.parse(fill.at) / 1000)}
                          {fill.subtitle ? ` · ${fill.subtitle}` : ""}
                        </span>
                        <span className="tnum shrink-0 font-mono text-[11px] text-ink">
                          {dollars(fill.copyUsd)}
                          {/* The ticket caps an order, so a larger position says what it is being cut
                              from rather than calling the cap their size. */}
                          {capped ? (
                            <span className="text-dim"> of {dollars(fill.fullUsd)}</span>
                          ) : null}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {current !== null && "fills" in current && current.hidden > 0 && current.fills.length > 0 ? (
            <p className="mt-2 text-[10px] leading-relaxed text-dim">
              {current.hidden} {current.hidden === 1 ? "fill is" : "fills are"} on markets that have
              closed, and hidden: a copy is a new order, and there is nothing left to buy.
            </p>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AsimovMark } from "@/components/AsimovMark";
import { ConnectButton } from "@/components/ConnectButton";
import { ReceiveSheet } from "@/components/ReceiveSheet";
import { SendSheet } from "@/components/SendSheet";
import { ArrowDown } from "@/components/icons/ArrowDown";
import { ArrowUp } from "@/components/icons/ArrowUp";
import { ago, usdMicro } from "@/lib/format";
import { useBalances } from "@/lib/balance";
import { fetchPositions, notifyPositionsChanged, type Position } from "@/lib/positions";
import type { Receipt } from "@/lib/receipts";
import { assertExecuted } from "@/lib/trade";
import { useCdpReady } from "@/lib/cdp-status";
import { useWallet } from "@/lib/wallet";

const usd = (micro: string | null) => (micro === null ? "—" : `$${(Number(micro) / 1e6).toFixed(2)}`);

/** A payout difference can be negative, so the sign has to sit outside the dollar sign. */
const money = (micro: string) => `${Number(micro) < 0 ? "-" : ""}${usd(String(Math.abs(Number(micro))))}`;

// Sells move real USDC on mainnet, so they sit behind the same gate as buys.
const TRADING_ENABLED = process.env.NEXT_PUBLIC_ALLOW_TRADING === "true";

export function PortfolioView() {
  const { account, signTransaction } = useWallet();
  const balances = useBalances();
  // Whether the email door exists is the gate's answer, not a fact about this screen: with the flag
  // off there is no row in the picker, so the hint must not send anyone looking for one.
  const cdpReady = useCdpReady();
  const [book, setBook] = useState<{ owner: string; items: Position[] } | null>(null);
  const [history, setHistory] = useState<{
    owner: string;
    items: Receipt[];
    problem: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "receive" | "send">(null);

  useEffect(() => {
    if (!account) return;
    const owner = account.address;
    let alive = true;
    fetchPositions(owner)
      .then((items) => {
        if (alive) setBook({ owner, items });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setBook({ owner, items: [] });
        setError(e instanceof Error ? e.message : "Could not load positions.");
      });
    return () => {
      alive = false;
    };
  }, [account]);

  /** Bumped after anything that moves money, so the history re-reads without a second code path. */
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!account) return;
    const owner = account.address;
    let alive = true;
    fetch(`/api/receipts?owner=${owner}`)
      .then(async (res) => ({ ok: res.ok, body: await res.json() }))
      .then(({ ok, body }) => {
        if (!alive) return;
        if (!ok) {
          setHistory({ owner, items: [], problem: body.error ?? "Could not load history." });
          return;
        }
        setHistory({ owner, items: (body.receipts ?? []) as Receipt[], problem: null });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setHistory({
          owner,
          items: [],
          problem: e instanceof Error ? e.message : "Could not load history.",
        });
      });
    return () => {
      alive = false;
    };
  }, [account, reload]);

  const claim = useCallback(
    async (positionPubkey: string) => {
      if (!account) return;
      setBusy(positionPubkey);
      setError(null);
      setNote(null);
      try {
        const built = await fetch("/api/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ positionPubkey, ownerPubkey: account.address }),
        }).then((r) => r.json());
        if (built.error) throw new Error(built.error);

        // The node simulated these exact bytes. A refusal means the wallet never opens.
        if (built.simulation?.verdict === "refused") {
          throw new Error(built.simulation.reason || "The node simulated this claim and it fails.");
        }

        const signed = await signTransaction(built.transaction);
        const landed = await fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signedTransaction: signed }),
        }).then((r) => r.json());
        if (landed.error) throw new Error(landed.error);

        // A signature is not a payout. When the chain has not settled it, say so instead of
        // refreshing into an unchanged Claim button that reads like nothing happened.
        setNote(
          landed.status === "confirmed"
            ? null
            : "Sent. Not confirmed by the chain yet. This row turns claimed when it is.",
        );

        const owner = account.address;
        setBook({ owner, items: await fetchPositions(owner) });
        notifyPositionsChanged();
        setReload((n) => n + 1);

        // The venue's payout figure is a promise; the wallet is what received it. Only a
        // disagreement, or a claim the chain rejected, is worth a line on screen.
        const promised = String(built.payoutUsd ?? "");
        if (/^\d+$/.test(promised) && landed.signature) {
          const reported = await fetch(
            `/api/payout?owner=${owner}&signature=${landed.signature}&expected=${promised}`,
          )
            .then((r) => r.json())
            .catch(() => null);

          if (reported?.verdict === "differs") {
            setNote(
              `The wallet received ${money(reported.arrived)}. The venue promised ${money(promised)}.`,
            );
          } else if (reported?.verdict === "failed") {
            setNote(reported.note);
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "The claim did not go through.");
      } finally {
        setBusy(null);
      }
    },
    [account, signTransaction],
  );

  /** Signs a venue-built transaction and lands it through /api/execute. */
  const submit = useCallback(
    async (transaction: string, context: Record<string, unknown>) => {
      const signed = await signTransaction(transaction);
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedTransaction: signed, context }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The venue rejected the submission.");
      return assertExecuted(body);
    },
    [signTransaction],
  );

  const exit = useCallback(
    async (positionPubkey: string) => {
      if (!account) return;
      setBusy(positionPubkey);
      setError(null);
      setNote(null);
      try {
        const built = await fetch("/api/sell", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ positionPubkey, ownerPubkey: account.address }),
        }).then((r) => r.json());
        if (built.error) throw new Error(built.error);

        await submit(built.transaction, built.context);

        const owner = account.address;
        setBook({ owner, items: await fetchPositions(owner) });
        notifyPositionsChanged();
        setReload((n) => n + 1);
      } catch (e) {
        setError(e instanceof Error ? e.message : "The sell did not go through.");
      } finally {
        setBusy(null);
      }
    },
    [account, submit],
  );

  const closeAll = useCallback(async () => {
    if (!account) return;
    setBusy("all");
    setError(null);
    setNote(null);
    try {
      const built = await fetch("/api/close-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerPubkey: account.address, slippageBps: 2500 }),
      }).then((r) => r.json());
      if (built.error) throw new Error(built.error);

      const sells = (built.sells ?? []) as { transaction: string; context: Record<string, unknown> }[];
      if (!sells.length) throw new Error("Nothing to close.");

      // One signed transaction per position: a failure on one must not hide the rest.
      const failed: string[] = [];
      for (const sell of sells) {
        try {
          await submit(sell.transaction, sell.context);
        } catch (e) {
          failed.push(e instanceof Error ? e.message : "unknown");
        }
      }

      const owner = account.address;
      setBook({ owner, items: await fetchPositions(owner) });
      notifyPositionsChanged();
      setReload((n) => n + 1);
      if (failed.length) {
        setError(`${failed.length} of ${sells.length} sells failed: ${failed[0]}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Close all did not go through.");
    } finally {
      setBusy(null);
    }
  }, [account, submit]);

  if (!account) {
    return (
      <div className="mt-6 rounded-md border border-line bg-surface p-5">
        <AsimovMark className="h-14 w-14 text-dim/70" />
        <p className="mt-4 text-[15px] font-medium leading-snug text-ink">
          Sign in to see your book
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          Positions, cost basis and P&amp;L appear the moment you are in. Every contract pays
          $1 when its market settles.
        </p>
        <div className="mt-4 flex items-center gap-2">
          <ConnectButton />
          <Link href="/markets" className="btn btn-sm btn-quiet text-muted">
            Browse markets
          </Link>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-dim">
          {cdpReady
            ? "A wallet on this device, or an email if you do not have one."
            : "A wallet on this device."}
        </p>
      </div>
    );
  }

  const positions = book?.owner === account.address ? book.items : null;
  if (positions === null) {
    return <p className="mt-6 text-[13px] text-muted">Loading positions.</p>;
  }

  const open = positions.filter((p) => !p.claimed);
  const cost = open.reduce((sum, p) => sum + Number(p.totalCostUsd ?? 0), 0);
  const value = open.reduce((sum, p) => sum + Number(p.valueUsd ?? 0), 0);
  const pnl = open.reduce((sum, p) => sum + Number(p.pnlUsd ?? 0), 0);

  // What the wallet is actually holding. Both stable mints, because a sale settles in JUPUSD and
  // a portfolio that only counts USDC reports a paid-out wallet as emptied. The read is three
  // states, so an unread wallet draws a dash rather than a confident zero.
  const held = balances.status === "ready" ? balances.balances : null;
  const cashUsdc = Number(held?.usdc ?? 0);
  const cashJupusd = Number(held?.jupusd ?? 0);
  const cash = cashUsdc + cashJupusd;
  const gas = held?.sol ?? 0;

  return (
    <div className="mt-4">
      {/* A wallet opens on the balance and the two things you can do with it. That is the shape
          Base, Trust Wallet and OKX all use, and it is the question this screen was not answering:
          it led with cost and P&L, which say how a book is doing rather than where the money is.

          Total is cash plus the marked value of what is open. SOL sits under it rather than inside
          it: it is fee money, not a position, and adding it would make the headline move whenever
          a market does. */}
      <div className="rounded-md border border-line bg-surface px-4 pb-4 pt-4">
        <p className="label text-dim">Total</p>
        <p className="tnum mt-1.5 text-[34px] font-extrabold leading-none tracking-[-0.03em] text-ink">
          {/* Both halves are micro: the cash read returns micro-USDC and the venue reports value
              in micro too (`usd()` divides by 1e6 for the strip below). Dividing one and not the
              other printed $1,081,800.32 for 32 cents and a $1.08 position. */}
          {held ? usdMicro(cash + value) : "\u2014"}
        </p>
        <p className="label mt-2 text-dim">
          {held ? `${gas.toFixed(4)} sol` : "sol \u2014"}
          {open.length
            ? ` \u00b7 ${open.length} position${open.length === 1 ? "" : "s"}`
            : ""}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 empty:hidden">
          <button type="button" onClick={() => setSheet("receive")} className="tile">
            <ArrowDown className="h-5 w-5" />
            Receive
          </button>
          {/* Sending moves money the same way a trade does, so it sits behind the same flag: with
              trading off this app is a reader, and a reader should not be handed a transfer out. */}
          {TRADING_ENABLED ? (
            <button type="button" onClick={() => setSheet("send")} className="tile">
              <ArrowUp className="h-5 w-5" />
              Send
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 rounded-md border border-line bg-surface">
        <div className="flex items-baseline justify-between px-4 pt-3">
          <span className="label text-dim">In the wallet</span>
          <span className="tnum font-mono text-[15px] text-ink">
            {held ? usd(String(cash)) : "\u2014"}
          </span>
        </div>
        <dl className="mt-2 border-t border-line">
          {[
            { key: "USDC", micro: cashUsdc, note: "what you stake with" },
            { key: "JUPUSD", micro: cashJupusd, note: "what a sale pays out in" },
          ].map((row) => (
            <div
              key={row.key}
              className="flex items-baseline justify-between border-b border-line/60 px-4 py-2 last:border-b-0"
            >
              <dt className="flex items-baseline gap-2">
                <span className="label text-ink">{row.key}</span>
                <span className="text-[11px] text-dim">{row.note}</span>
              </dt>
              <dd className="tnum font-mono text-[13px] text-ink">
                {held ? usd(String(row.micro)) : "\u2014"}
              </dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between px-4 py-2">
            <dt className="flex items-baseline gap-2">
              <span className="label text-dim">SOL</span>
              <span className="text-[11px] text-dim">fees</span>
            </dt>
            <dd className="tnum font-mono text-[13px] text-muted">
              {held ? gas.toFixed(4) : "\u2014"}
            </dd>
          </div>
        </dl>
      </div>
      <div className="mt-3 border border-line rounded-md bg-surface p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-dim">Cost</p>
            <p className="tnum mt-1 text-[15px] text-ink">{usd(String(cost))}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-dim">Value</p>
            <p className="tnum mt-1 text-[15px] text-ink">{usd(String(value))}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-dim">P&amp;L</p>
            <p className={`tnum mt-1 font-mono text-[15px] ${pnl >= 0 ? "text-ink" : "text-dim"}`}>
              {pnl >= 0 ? "+" : ""}
              {money(String(pnl))}
            </p>
          </div>
        </div>


        {open.length > 1 ? (
          <button
            type="button"
            onClick={() => void closeAll()}
            disabled={!TRADING_ENABLED || busy === "all"}
            className="btn btn-sm btn-secondary mt-3 w-full text-muted"
          >
            {busy === "all" ? "Closing" : `Close all ${open.length} positions`}
          </button>
        ) : null}

        {!TRADING_ENABLED ? (
          <p className="mt-2 text-center text-[11px] leading-relaxed text-dim">
            Selling is off in this build. Set NEXT_PUBLIC_ALLOW_TRADING=true to sign exits.
          </p>
        ) : null}
      </div>

      {note ? (
        <p className="mt-3 border border-line rounded-md bg-surface px-3 py-2 text-[12px] leading-relaxed text-dim">
          {note}
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 border border-line rounded-md bg-surface px-3 py-2 text-[12px] leading-relaxed text-muted">
          {error}
        </p>
      ) : null}

      {positions.length === 0 ? (
        <div className="mt-4 border border-line rounded-md bg-surface p-5">
          <AsimovMark className="h-14 w-14 text-dim/70" />
          <p className="mt-4 text-[14px] font-medium text-ink">
            {history && history.items.length > 0 ? "Nothing open" : "No positions yet"}
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            {history && history.items.length > 0
              ? "Everything you were holding has settled. The amounts are under Settled, with the mint each one paid in."
              : "Open a market and place an order. Filled orders show up here within seconds."}
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {positions.map((p) => {
            const positive = Number(p.pnlUsd ?? 0) >= 0;
            return (
              <li key={p.pubkey} className="border border-line rounded-md bg-surface p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={[
                          "label rounded-[2px] border px-1.5 py-[3px]",
                          p.isYes ? "border-line bg-raised text-ink" : "border-line bg-transparent text-dim",
                        ].join(" ")}
                      >
                        {p.isYes ? "Yes" : "No"}
                      </span>
                      <span className="tnum font-mono text-[11px] text-dim">
                        {Number(p.contractsDecimal).toFixed(2)} contracts
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[14px] font-medium leading-snug text-ink">
                      {p.marketMetadata?.title ?? p.marketId}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`tnum font-mono text-[15px] ${positive ? "text-ink" : "text-dim"}`}>
                      {/* Sign outside the dollar sign, and only one of them: `usd()` on a negative
                          micro value printed "$-3.81". */}
                      {p.pnlUsd === null
                        ? "\u2014"
                        : `${positive ? "+" : ""}${money(p.pnlUsd)}`}
                    </p>
                    <p className="tnum mt-0.5 text-[11px] text-dim">
                      {p.pnlUsdPercent === null ? "—" : `${p.pnlUsdPercent.toFixed(1)}%`}
                    </p>
                  </div>
                </div>

                {/* Three facts in one grid, so two positions can be compared by reading a column
                    instead of parsing a sentence. */}
                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line/60 pt-2 text-center">
                  <div>
                    <dt className="label text-dim">Cost</dt>
                    <dd className="tnum mt-0.5 font-mono text-[12px] text-ink">{usd(p.totalCostUsd)}</dd>
                  </div>
                  <div>
                    <dt className="label text-dim">Now</dt>
                    <dd className="tnum mt-0.5 font-mono text-[12px] text-ink">{usd(p.valueUsd)}</dd>
                  </div>
                  <div>
                    <dt className="label text-dim">Pays</dt>
                    <dd className="tnum mt-0.5 font-mono text-[12px] text-ink">{usd(p.payoutUsd)}</dd>
                  </div>
                </dl>

                {p.claimable && !p.claimed ? (
                  <button
                    type="button"
                    onClick={() => void claim(p.pubkey)}
                    disabled={busy === p.pubkey}
                    className="btn btn-sm btn-primary mt-2.5 w-full"
                  >
                    {busy === p.pubkey ? "Claiming" : `Claim ${usd(p.payoutUsd)}`}
                  </button>
                ) : null}

                {!p.claimable && !p.claimed ? (
                  <button
                    type="button"
                    onClick={() => void exit(p.pubkey)}
                    disabled={!TRADING_ENABLED || busy === p.pubkey}
                    className="btn btn-sm btn-secondary mt-2.5 w-full text-muted"
                  >
                    {busy === p.pubkey
                      ? "Selling"
                      : `Exit ${Number(p.contractsDecimal).toFixed(2)} contracts`}
                  </button>
                ) : null}

                {p.claimed ? (
                  <p className="mt-2 text-[11px] text-dim">Payout claimed.</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <section className="mt-5">
        <div className="flex items-baseline justify-between">
          <p className="label text-dim">Settled</p>
          <p className="text-[11px] text-dim">from the wallet, not the venue</p>
        </div>

        {history && history.owner === account.address ? (
          history.problem ? (
            <p className="mt-2 text-[12px] leading-relaxed text-muted">{history.problem}</p>
          ) : history.items.length === 0 ? (
            <p className="mt-2 text-[12px] text-dim">Nothing has settled in this wallet yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line/60 border border-line rounded-md bg-surface">
              {history.items.map((receipt) => {
                const usdc = receipt.usdcDelta === null ? null : Number(receipt.usdcDelta);
                const jupusd = receipt.jupusdDelta === null ? null : Number(receipt.jupusdDelta);
                // Both mints can move in one transaction: creating an order sends 5.00 USDC and
                // returns 0.005 JUPUSD of change. The row names the movement that is worth reading,
                // which is the larger of the two, and the mint it happened in.
                const moved = [
                  usdc === null ? null : { micro: usdc, mint: "USDC" },
                  jupusd === null ? null : { micro: jupusd, mint: "JUPUSD" },
                ]
                  .filter((entry): entry is { micro: number; mint: string } => entry !== null && entry.micro !== 0)
                  .sort((a, b) => Math.abs(b.micro) - Math.abs(a.micro))[0] ?? null;
                return (
                  <li key={receipt.signature} className="px-3 py-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="tnum font-mono text-[11px] text-dim">
                        {receipt.blockTime === null ? "unknown time" : ago(receipt.blockTime)}
                      </span>
                      <span className="tnum font-mono text-[12px]">
                        {moved ? (
                          <>
                            <span className={moved.micro > 0 ? "text-ink" : "text-muted"}>
                              {moved.micro > 0 ? "+" : "-"}
                              {usd(String(Math.abs(moved.micro)))}
                            </span>{" "}
                            <span className="label text-dim">{moved.mint}</span>
                          </>
                        ) : (
                          <span className="text-dim">{receipt.failed ? "failed" : "no money moved"}</span>
                        )}
                      </span>
                    </div>
                    {receipt.failed && receipt.error ? (
                      <p className="mt-1 text-[11px] leading-relaxed text-dim">{receipt.error}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <p className="mt-2 text-[12px] text-dim">Loading history.</p>
        )}
      </section>
      <ReceiveSheet open={sheet === "receive"} onClose={() => setSheet(null)} address={account.address} />
      <SendSheet open={sheet === "send"} onClose={() => setSheet(null)} owner={account.address} />
    </div>
  );
}

"use client";

import { useState } from "react";
import { CATEGORIES, formatUsdc } from "@/lib/markets";
import { openWalletPicker } from "./ConnectButton";
import { useWallet } from "@/lib/wallet";

type Quote = {
  createId: string;
  paymentUsdc: string;
  liquidityInjectionUsdc: string;
  platformRevenueUsdc: string;
  expectedEventPda: string;
  expiresAt: string;
};

type Stage = "form" | "quoting" | "quoted" | "signing" | "registering" | "done";

/**
 * Create a market on Panta. Four calls, and the order is not ours to choose: quote the fee,
 * build an unsigned transaction, sign it and land it, then register the signature.
 *
 * The window is tight on purpose. The build's blockhash lives about sixty seconds, so this
 * screen is built to be finished in one pass: fill, read the fee, sign, done. Anything that
 * needs a re-quote says so instead of quietly signing a stale one.
 */
export function CreateMarket({ configured }: { configured: boolean }) {
  const { account, signTransaction } = useWallet();
  const [question, setQuestion] = useState("");
  const [rule, setRule] = useState("");
  const [source, setSource] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [stage, setStage] = useState<Stage>("form");
  const [error, setError] = useState<string | null>(null);
  const [marketId, setMarketId] = useState<string | null>(null);

  const busy = stage === "quoting" || stage === "signing" || stage === "registering";
  const canQuote =
    configured && question.trim().length >= 12 && rule.trim().length >= 12 && Boolean(account);

  async function post(path: string, body: unknown) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) throw new Error((data.error as string) ?? `${path} answered ${response.status}.`);
    return data;
  }

  async function onQuote() {
    if (!account) return openWalletPicker();
    setError(null);
    setStage("quoting");
    try {
      const data = await post("/api/markets/quote", {
        wallet: account.address,
        question,
        resolutionRule: rule,
        source,
        category,
      });
      setQuote(data as unknown as Quote);
      setStage("quoted");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Quote failed.");
      setStage("form");
    }
  }

  async function onCreate() {
    if (!quote || !account) return;
    setError(null);
    try {
      setStage("signing");
      const built = await post("/api/markets/build", { createId: quote.createId });
      const signed = await signTransaction(built.transaction as string);

      const landed = await post("/api/submit", { signedTransaction: signed });
      if (landed.status === "failed") throw new Error(String(landed.error ?? "The transaction failed on chain."));

      setStage("registering");
      const market = await post("/api/markets/register", {
        createId: quote.createId,
        signature: landed.signature,
      });
      setMarketId(String(market.event));
      setStage("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the market.");
      setStage("quoted");
    }
  }

  if (marketId) {
    return (
      <div className="mt-5 rounded-md border border-line bg-surface p-3">
        <p className="label text-dim">Created</p>
        <p className="mt-1 font-mono text-[12px] leading-relaxed text-ink">{marketId}</p>
        <p className="mt-2 text-[12px] leading-relaxed text-muted">
          Panta has it registered on chain. This address is the market id in every later call,
          and it is not in the Jupiter feed, because Jupiter only lists Polymarket.
        </p>
      </div>
    );
  }

  return (
    <>
      <section className="mt-5 rounded-md border border-line">
        <div className="plate flex items-center justify-between px-2 py-1.5">
          <span className="label">{account ? "Ready" : "No wallet"}</span>
          <span className="label">panta ✳ usdc</span>
        </div>

        <div className="divide-y divide-line">
          <label className="flex items-baseline gap-3 px-3 py-3">
            <span className="label w-[64px] shrink-0 text-dim">Question</span>
            <textarea
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                setQuote(null);
                setStage("form");
              }}
              rows={2}
              placeholder="Will…"
              className="min-w-0 flex-1 resize-none bg-transparent text-[13px] text-ink outline-none placeholder:text-dim"
            />
          </label>

          <label className="flex items-baseline gap-3 px-3 py-3">
            <span className="label w-[64px] shrink-0 text-dim">Settles</span>
            <textarea
              value={rule}
              onChange={(e) => {
                setRule(e.target.value);
                setQuote(null);
                setStage("form");
              }}
              rows={2}
              placeholder="Resolves YES if…"
              className="min-w-0 flex-1 resize-none bg-transparent text-[13px] text-ink outline-none placeholder:text-dim"
            />
          </label>

          <label className="flex items-baseline gap-3 px-3 py-3">
            <span className="label w-[64px] shrink-0 text-dim">Source</span>
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="https://"
              inputMode="url"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-dim"
            />
          </label>

          <label className="flex items-baseline gap-3 px-3 py-3">
            <span className="label w-[64px] shrink-0 text-dim">Tag</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-surface">
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="border-t border-line p-3">
          {quote ? (
            <div className="mb-2 space-y-0.5">
              <p className="flex items-baseline justify-between text-[12px] text-muted">
                <span>Liquidity</span>
                <span className="font-mono">{formatUsdc(quote.liquidityInjectionUsdc)}</span>
              </p>
              <p className="flex items-baseline justify-between text-[12px] text-muted">
                <span>Panta</span>
                <span className="font-mono">{formatUsdc(quote.platformRevenueUsdc)}</span>
              </p>
              <p className="flex items-baseline justify-between text-[13px] text-ink">
                <span>Total</span>
                <span className="font-mono">{formatUsdc(quote.paymentUsdc)} USDC</span>
              </p>
            </div>
          ) : (
            <p className="mb-2 text-[11px] leading-relaxed text-muted">
              Creation costs USDC on mainnet and is not refunded. Quote first: the fee is priced
              before anything is signed.
            </p>
          )}

          <button
            type="button"
            onClick={() => void (quote ? onCreate() : onQuote())}
            disabled={busy || (quote ? false : !canQuote)}
            className="btn btn-primary w-full"
          >
            {!configured
              ? "Creation is off in this build"
              : !account
                ? "Connect wallet to create"
                : stage === "quoting"
                  ? "Quoting"
                  : stage === "signing"
                    ? "Sign in your wallet"
                    : stage === "registering"
                      ? "Registering"
                      : quote
                        ? `Create market · ${formatUsdc(quote.paymentUsdc)} USDC`
                        : "Quote fee"}
          </button>

          {error ? <p className="mt-2 text-[11px] leading-relaxed text-no">{error}</p> : null}
        </div>
      </section>

      <p className="mt-4 text-[11px] leading-relaxed text-muted">
        Starts an hour out, closes in seven days, resolves an hour after that. Panta owns the
        oracle and the liquidity; Asimov never holds the money and never signs.
      </p>
    </>
  );
}

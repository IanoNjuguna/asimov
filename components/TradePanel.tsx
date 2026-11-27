"use client";

import { useMemo, useState } from "react";
import { contractsFor, payoutFor, profitFor } from "@/lib/format";

export function TradePanel({
  yesPrice,
  noPrice,
}: {
  yesPrice: number;
  noPrice: number;
}) {
  const [side, setSide] = useState<"yes" | "no">("yes");
  const [stake, setStake] = useState("5");

  const price = side === "yes" ? yesPrice : noPrice;
  const amount = Number.parseFloat(stake) || 0;
  const valid = amount >= 5;

  const { contracts, payout, profit } = useMemo(
    () => ({
      contracts: contractsFor(amount, price),
      payout: payoutFor(amount, price),
      profit: profitFor(amount, price),
    }),
    [amount, price],
  );

  return (
    <section className="mx-4 mt-5 border border-line">
      {/* Side selection speaks the same language as the price bar: filled is chosen, hairline is not. */}
      <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
        {(["yes", "no"] as const).map((s) => {
          const on = s === side;
          const p = s === "yes" ? yesPrice : noPrice;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setSide(s)}
              className={[
                "flex items-center justify-between px-3 py-3 transition-colors",
                on ? "plate" : "text-muted active:bg-surface",
              ].join(" ")}
            >
              <span className={["label-lg", on ? "" : "text-dim"].join(" ")}>{s}</span>
              <span className="tnum font-mono text-[13px]">{Math.round((p / 1e6) * 100)}¢</span>
            </button>
          );
        })}
      </div>

      <label className="flex items-center gap-3 border-b border-line px-3 py-3.5">
        <span className="label w-12 shrink-0 text-dim">Stake</span>
        <span className="text-[14px] text-dim">$</span>
        <input
          value={stake}
          onChange={(e) => setStake(e.target.value.replace(/[^0-9.]/g, ""))}
          inputMode="decimal"
          className="tnum min-w-0 flex-1 bg-transparent font-mono text-[19px] text-ink outline-none placeholder:text-dim"
          placeholder="5"
        />
        <span className="label text-dim">USDC</span>
      </label>

      <dl className="divide-y divide-line/70">
        {[
          { k: "Contracts", v: contracts.toFixed(2) },
          { k: `Payout if ${side}`, v: `$${payout.toFixed(2)}` },
          { k: "Profit", v: `+$${profit.toFixed(2)}` },
        ].map((r) => (
          <div key={r.k} className="flex items-baseline justify-between px-3 py-2">
            <dt className="label text-dim">{r.k}</dt>
            <dd className="tnum font-mono text-[13px] text-ink">{r.v}</dd>
          </div>
        ))}
      </dl>

      <div className="p-3">
        <button
          type="button"
          disabled
          className={[
            "label-lg w-full py-3.5 transition-colors",
            valid
              ? "plate"
              : "border border-line text-dim",
          ].join(" ")}
        >
          {valid ? "Connect wallet to trade" : "Minimum $5"}
        </button>
        <p className="label mt-2.5 text-center leading-[1.6] text-dim">
          Fees on executed trades only
          <br />
          Winning contracts pay $1 at settlement
        </p>
      </div>
    </section>
  );
}

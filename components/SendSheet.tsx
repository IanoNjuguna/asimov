"use client";

import { useMemo, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { useBalances } from "@/lib/balance";
import { notifyPositionsChanged } from "@/lib/positions";
import { toBaseUnits } from "@/lib/send";
import { useWallet } from "@/lib/wallet";

/**
 * Sending out of the wallet, in the order a person does it: who, how much, what it costs, then the
 * wallet signs.
 *
 * The review line names three numbers rather than one, because a transfer is not one number. The
 * fee is separate from the amount, and when the receiver has never held this token the sender also
 * opens their account, which is a rent deposit of about eleven cents. Wallets that fold that into
 * "network fee" are the reason people think a transfer cost more than it did.
 */

const ASSETS = ["USDC", "SOL", "JUPUSD"] as const;
type Asset = (typeof ASSETS)[number];

const DECIMALS: Record<Asset, number> = { SOL: 9, USDC: 6, JUPUSD: 6 };

/** Base58 of a 32-byte key, same test the route runs. */
const PUBKEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

const fixed = (value: number, digits: number) =>
  value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

type Built = {
  transaction: string;
  opensAccount: boolean;
  feeSol: number;
  rentSol: number;
};

export function SendSheet({
  open,
  onClose,
  owner,
}: {
  open: boolean;
  onClose: () => void;
  owner: string;
}) {
  const { signTransaction } = useWallet();
  const balances = useBalances();
  const held = balances.status === "ready" ? balances.balances : null;

  const [asset, setAsset] = useState<Asset>("USDC");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [built, setBuilt] = useState<Built | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  // A dismissed sheet forgets the address and the amount: an address typed into a sheet that was
  // closed by accident is worse restored than retyped. Reset on the way out rather than in an
  // effect, because that is a state change caused by an event, not by a re-render.
  const close = () => {
    setTo("");
    setAmount("");
    setBuilt(null);
    setError(null);
    setSent(null);
    setBusy(false);
    onClose();
  };

  const available = useMemo(() => {
    if (!held) return null;
    if (asset === "SOL") return Number(held.sol);
    if (asset === "USDC") return Number(held.usdc) / 1e6;
    return Number(held.jupusd) / 1e6;
  }, [asset, held]);

  const baseUnits = toBaseUnits(amount, DECIMALS[asset]);
  const parsed = baseUnits === null ? null : Number(amount.replace(/,/g, ""));
  const valid =
    PUBKEY.test(to) && to !== owner && parsed !== null && parsed > 0 && (available === null || parsed <= available);

  const max = () => {
    if (available === null) return;
    // SOL keeps the fee back. Sending the whole balance builds a transaction that cannot pay for
    // itself, and the node refuses it after the wallet has already been asked to sign.
    const keep = asset === "SOL" ? 0.00001 : 0;
    setAmount(String(Math.max(0, available - keep).toFixed(asset === "SOL" ? 6 : 2)));
  };

  async function review() {
    if (!valid || baseUnits === null) return;
    setBusy(true);
    setError(null);
    setSent(null);
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerPubkey: owner, toPubkey: to.trim(), asset, amount: baseUnits }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not build the transfer.");
      if (body.simulation?.verdict === "refused") {
        throw new Error(body.simulation.reason || "The node simulated this transfer and it fails.");
      }
      setBuilt(body as Built);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not build the transfer.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!built) return;
    setBusy(true);
    setError(null);
    try {
      const signed = await signTransaction(built.transaction);
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedTransaction: signed }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The transfer did not land.");

      setSent(
        body.status === "confirmed"
          ? `Sent ${amount} ${asset}.`
          : `Sent ${amount} ${asset}. The chain has not confirmed it yet.`,
      );
      setBuilt(null);
      setAmount("");
      setTo("");
      notifyPositionsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The transfer did not land.");
    } finally {
      setBusy(false);
    }
  }

  const options = ASSETS.filter((key) => key !== "JUPUSD" || (held && Number(held.jupusd) > 0));

  return (
    <Sheet open={open} onClose={close} labelledBy="send-title">
      <p id="send-title" className="label-lg text-ink">
        send
      </p>

      <div role="radiogroup" aria-label="Asset" className="mt-3 grid grid-cols-2 gap-1.5">
        {options.map((key) => {
          const on = key === asset;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setAsset(key);
                setAmount("");
                setBuilt(null);
                setError(null);
              }}
              className={[
                "flex items-center justify-center rounded-md border px-2 py-2.5",
                on ? "plate border-ink" : "border-line text-muted active:bg-surface",
              ].join(" ")}
            >
              <span className="label">{key}</span>
            </button>
          );
        })}
      </div>

      <label htmlFor="send-to" className="label mt-4 block text-dim">
        to
      </label>
      <input
        id="send-to"
        value={to}
        onChange={(e) => {
          setTo(e.target.value);
          setBuilt(null);
        }}
        placeholder="Solana address"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="mt-1.5 h-11 w-full rounded-[10px] border border-line bg-surface px-3 font-mono text-[12px] text-ink placeholder:text-dim focus:border-ink focus:outline-none"
      />

      <div className="mt-3 flex items-end justify-between">
        <label htmlFor="send-amount" className="label text-dim">
          amount
        </label>
        <button type="button" onClick={max} className="label text-dim underline-offset-2 active:opacity-70">
          {available === null
            ? "max"
            : `max ${fixed(available, asset === "SOL" ? 4 : 2)}`}
        </button>
      </div>
      <input
        id="send-amount"
        value={amount}
        onChange={(e) => {
          setAmount(e.target.value);
          setBuilt(null);
        }}
        inputMode="decimal"
        placeholder="0.00"
        className="tnum mt-1.5 h-11 w-full rounded-[10px] border border-line bg-surface px-3 font-mono text-[15px] text-ink placeholder:text-dim focus:border-ink focus:outline-none"
      />

      {built ? (
        <dl className="mt-4 border-t border-line pt-3 text-[12px]">
          <div className="flex items-baseline justify-between py-1">
            <dt className="text-muted">To</dt>
            <dd className="font-mono text-ink">{short(to.trim())}</dd>
          </div>
          <div className="flex items-baseline justify-between py-1">
            <dt className="text-muted">Network fee</dt>
            <dd className="tnum font-mono text-muted">{built.feeSol.toFixed(6)} SOL</dd>
          </div>
          {built.opensAccount ? (
            <div className="flex items-baseline justify-between py-1">
              <dt className="text-muted">Their {asset} account</dt>
              <dd className="tnum font-mono text-muted">{built.rentSol.toFixed(6)} SOL</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {built?.opensAccount ? (
        <p className="mt-2 text-[11px] leading-relaxed text-dim">
          They have never held {asset}. This transfer opens their account, and the rent stays with
          that account until it is closed.
        </p>
      ) : null}

      {error ? <p className="mt-3 text-[12px] leading-relaxed text-no">{error}</p> : null}
      {sent ? <p className="mt-3 text-[12px] leading-relaxed text-yes">{sent}</p> : null}

      {built ? (
        <button type="button" onClick={send} disabled={busy} className="btn btn-primary mt-4 w-full">
          {busy ? "Waiting for your wallet" : "Sign and send"}
        </button>
      ) : (
        <button
          type="button"
          onClick={review}
          disabled={!valid || busy}
          className="btn btn-primary mt-4 w-full"
        >
          {busy ? "Building" : "Review"}
        </button>
      )}
    </Sheet>
  );
}

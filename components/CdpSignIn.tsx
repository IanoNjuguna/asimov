"use client";

import {
  useCurrentUser,
  useSignInWithEmail,
  useSolanaAccounts,
  useVerifyEmailOTP,
} from "@coinbase/cdp-hooks";
import { useState } from "react";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

/**
 * Email login, in our own chrome. Three states: ask for the address, ask for the six
 * digits, then show the wallet that now exists. No vendor footer, no modal of theirs.
 *
 * The wallet this creates is not connected here. It registers on the Wallet Standard,
 * so `lib/wallet.tsx` lists it and the reader picks it like any other wallet.
 */
export function CdpSignIn({ onDone }: { onDone?: () => void }) {
  const { currentUser } = useCurrentUser();
  const { solanaAccounts } = useSolanaAccounts();
  const { signInWithEmail } = useSignInWithEmail();
  const { verifyEmailOTP } = useVerifyEmailOTP();

  const [email, setEmail] = useState("");
  const [flowId, setFlowId] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const address = solanaAccounts?.[0]?.address ?? null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await signInWithEmail({ email: email.trim() });
      setFlowId(result.flowId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await verifyEmailOTP({ flowId, otp: otp.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code was not accepted.");
    } finally {
      setBusy(false);
    }
  }

  if (currentUser && address) {
    return (
      <div className="space-y-2 px-2.5 py-2">
        <p className="label text-dim">Email wallet</p>
        <p className="font-mono text-[13px] text-ink">{short(address)}</p>
        <p className="text-[11px] leading-relaxed text-muted">
          Now in your wallet list. Pick it above to trade from it.
        </p>
        {onDone ? (
          <button type="button" onClick={onDone} className="btn btn-xs btn-secondary w-full">
            Done
          </button>
        ) : null}
      </div>
    );
  }

  if (flowId) {
    return (
      <form onSubmit={verify} className="space-y-2 px-2.5 py-2">
        <p className="text-[12px] leading-relaxed text-muted">
          Six digits sent to {email}. They expire in ten minutes.
        </p>
        <input
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Six digit code"
          placeholder="000000"
          className="w-full rounded-md border border-line bg-canvas px-2.5 py-2 font-mono text-[16px] tracking-[0.3em] text-ink outline-none focus:border-signal"
        />
        <button type="submit" disabled={busy || otp.length !== 6} className="btn btn-sm btn-primary w-full">
          {busy ? "Checking" : "Verify"}
        </button>
        {error ? <p className="text-[11px] leading-relaxed text-no">{error}</p> : null}
      </form>
    );
  }

  return (
    <form onSubmit={send} className="space-y-2 px-2.5 py-2">
      <p className="text-[12px] leading-relaxed text-muted">
        No wallet? One is created for your email, and you can export it later.
      </p>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-label="Email address"
        placeholder="you@example.com"
        autoComplete="email"
        className="w-full rounded-md border border-line bg-canvas px-2.5 py-2 text-[13px] text-ink outline-none focus:border-signal"
      />
      <button type="submit" disabled={busy || !email.includes("@")} className="btn btn-sm btn-primary w-full">
        {busy ? "Sending" : "Send code"}
      </button>
      {error ? <p className="text-[11px] leading-relaxed text-no">{error}</p> : null}
    </form>
  );
}

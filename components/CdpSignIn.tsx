"use client";

import {
  useCurrentUser,
  useSignInWithEmail,
  useSolanaAccounts,
  useVerifyEmailOTP,
} from "@coinbase/cdp-hooks";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "./icons/ArrowLeft";
import { Check } from "./icons/Check";
import { Envelope } from "./icons/Envelope";

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

const RESEND_SECONDS = 60;

/**
 * Email login, in our own chrome: one card, two questions, then the wallet that now
 * exists. No vendor modal, no footer, and no third step asking the reader to pick the
 * wallet they just made. `CdpAutoConnect` connects it as soon as it registers.
 *
 * The six boxes are drawn from one real input sitting over them, so paste, the
 * keyboard's one-time-code suggestion and the numeric keypad all work, and the code
 * goes in the moment the sixth digit lands: an OTP screen with a button under it asks
 * the reader to confirm a code the app already has.
 */
export function CdpSignIn({
  onDone,
  onStep,
}: {
  onDone?: () => void;
  onStep?: (step: "email" | "code" | "in") => void;
}) {
  const { currentUser } = useCurrentUser();
  const { solanaAccounts } = useSolanaAccounts();
  const { signInWithEmail } = useSignInWithEmail();
  const { verifyEmailOTP } = useVerifyEmailOTP();

  const [email, setEmail] = useState("");
  const [flowId, setFlowId] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [arrived, setArrived] = useState(false);
  const [left, setLeft] = useState(0);
  const emailField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);

  const address = solanaAccounts?.[0]?.address ?? null;
  const inTheRoom = arrived || Boolean(currentUser && address);

  // The card says which question it is asking, so the panel below can take the wallet
  // list away while a code is being typed. Two doors at the first step, one door after.
  const stage = inTheRoom ? "in" : flowId ? "code" : "email";
  useEffect(() => {
    onStep?.(stage);
  }, [onStep, stage]);

  // One second at a time; the last tick turns the countdown into a button.
  useEffect(() => {
    if (left === 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  useEffect(() => {
    if (flowId) codeField.current?.focus();
    else emailField.current?.focus();
  }, [flowId]);

  // A verified card is a receipt, not a destination: it holds long enough to be read,
  // then gets out of the way of the thing the reader signed in to do.
  useEffect(() => {
    if (!arrived || !onDone) return;
    const id = setTimeout(onDone, 1400);
    return () => clearTimeout(id);
  }, [arrived, onDone]);

  async function send() {
    if (busy) return;
    if (!email.includes("@")) {
      setError("Enter an email address.");
      emailField.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await signInWithEmail({ email: email.trim() });
      setFlowId(result.flowId);
      setOtp("");
      setLeft(RESEND_SECONDS);
    } catch (err) {
      // The vendor's own copy for a blocked request is "Network Error", which names the
      // transport rather than the fix. Anything it says about the address itself is
      // worth passing through, because only it knows what it refused.
      const said = err instanceof Error ? err.message : "";
      setError(
        /network|failed to fetch/i.test(said)
          ? "Could not reach the sign-in service. Check the connection and try again."
          : said || "Could not send the code. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(code: string) {
    setError(null);
    setBusy(true);
    try {
      await verifyEmailOTP({ flowId, otp: code });
      setArrived(true);
    } catch {
      // The vendor's message is about its own flow. What the reader needs is the fix.
      setOtp("");
      codeField.current?.focus();
      setError("That code was not accepted. Check the digits, or send a new one.");
    } finally {
      setBusy(false);
    }
  }

  function typeCode(raw: string) {
    const next = raw.replace(/\D/g, "").slice(0, 6);
    setOtp(next);
    if (next.length === 6 && !busy) void verify(next);
  }

  if (inTheRoom) {
    return (
      <div className="py-3 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center bg-raised text-yes">
          <Check className="h-6 w-6" />
        </div>
        <p className="mt-3.5 text-[15px] font-medium text-ink">You are in</p>
        {address ? <p className="mt-1 font-mono text-[11px] text-muted">{short(address)}</p> : null}
        {arrived ? null : (
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={onDone} className="btn btn-sm btn-secondary">
              Done
            </button>
          </div>
        )}
      </div>
    );
  }

  if (flowId) {
    return (
      <form
        className="relative"
        onSubmit={(event) => {
          event.preventDefault();
          if (otp.length === 6) void verify(otp);
        }}
      >
        <button
          type="button"
          aria-label="Back to the email step"
          onClick={() => {
            setFlowId("");
            setOtp("");
            setError(null);
          }}
          className="btn btn-quiet btn-icon btn-xs absolute -left-2 -top-4 text-muted"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="mx-auto grid h-11 w-11 place-items-center bg-raised text-muted">
          <Envelope className="h-5 w-5" />
        </div>
        <p className="mt-3 text-center text-[13px] leading-relaxed text-muted">Six digits, sent to</p>
        <p className="mt-0.5 truncate text-center text-[13px] font-medium text-ink">{email}</p>

        <div className="relative mt-5">
          <div className="grid grid-cols-6 gap-1.5" aria-hidden>
            {Array.from({ length: 6 }, (_, i) => {
              const active = i === Math.min(otp.length, 5);
              return (
                <div
                  key={i}
                  className={`grid h-12 select-none place-items-center border font-mono text-[17px] text-ink ${
                    otp[i] ? "bg-raised" : ""
                  } ${active ? "border-signal" : "border-line"}`}
                >
                  {otp[i] ?? ""}
                </div>
              );
            })}
          </div>
          <input
            ref={codeField}
            value={otp}
            onChange={(event) => typeCode(event.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="Six digit code"
            className="absolute inset-0 h-full w-full bg-transparent text-transparent caret-transparent outline-none"
          />
        </div>

        {error ? (
          <p className="mt-3 text-center text-[11px] leading-relaxed text-no">{error}</p>
        ) : busy ? (
          <p className="mt-3 text-center text-[11px] text-dim">Checking</p>
        ) : null}

        <div className="mt-4 flex h-8 items-center justify-center">
          {left > 0 ? (
            <p className="text-[11px] text-dim">Resend code in {left}s</p>
          ) : (
            <button type="button" onClick={() => void send()} className="btn btn-quiet btn-xs text-muted">
              Resend code
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <h2 id="signin-title" className="text-center text-[17px] font-semibold tracking-tight text-ink">
        Sign in
      </h2>

      <label htmlFor="signin-email" className="label mt-6 block text-dim">
        Email address
      </label>
      <input
        id="signin-email"
        ref={emailField}
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        autoComplete="email"
        inputMode="email"
        placeholder="name@example.com"
        className="mt-2 h-11 w-full rounded-[4px] border border-line bg-canvas px-3 text-[14px] text-ink outline-none placeholder:text-dim focus:border-signal"
      />

      <button type="submit" disabled={busy} className="btn btn-primary mt-4 w-full">
        {busy ? "Sending" : "Continue"}
      </button>

      {error ? <p className="mt-3 text-center text-[11px] leading-relaxed text-no">{error}</p> : null}

      <p className="mt-4 text-center text-[11px] leading-relaxed text-dim">
        A wallet is created for this email.
      </p>
    </form>
  );
}

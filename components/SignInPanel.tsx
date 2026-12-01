"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useWallet } from "@/lib/wallet";
import { useCdpReady } from "@/lib/cdp-status";
import { CDP_ENABLED } from "@/lib/cdp-config";

type SignInStage = "email" | "code" | "in";

type SignInProps = { onDone?: () => void; onStep?: (step: SignInStage) => void };

/** The SDK's own wallet is what the email flow creates, so it is not a row to pick. */
const isCdpWallet = (features: Record<string, unknown>) => features["cdp:"] === true;

/**
 * Everything the sign-in card says, in one card: the email door at the top, then the
 * wallets this device already has. Two doors, one decision, no menu to open first.
 *
 * The title belongs to whoever is at the top. With the email flow present that is the
 * flow itself, because its second step replaces the title with a back arrow and the
 * envelope; with the flag off, or while the chunk is still arriving, this panel draws
 * it.
 */
export function SignInPanel({ onClose }: { onClose?: () => void }) {
  const cdpReady = useCdpReady();
  const emailLoginOn = CDP_ENABLED && cdpReady;
  const { wallets, connect } = useWallet();
  const [SignIn, setSignIn] = useState<ComponentType<SignInProps> | null>(null);
  const [stage, setStage] = useState<SignInStage>("email");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!emailLoginOn || SignIn) return;
    let alive = true;
    void import("./CdpSignIn").then((mod) => {
      if (alive) setSignIn(() => mod.CdpSignIn);
    });
    return () => {
      alive = false;
    };
  }, [emailLoginOn, SignIn]);

  const withWallet = wallets.filter((w) => !isCdpWallet(w.features as Record<string, unknown>));

  return (
    <div>
      {emailLoginOn && SignIn ? (
        <SignIn onDone={onClose} onStep={setStage} />
      ) : (
        <>
          <h2 id="signin-title" className="text-center text-[17px] font-semibold tracking-tight text-ink">
            Sign in
          </h2>
          {emailLoginOn ? <p className="mt-6 text-center text-[11px] text-dim">Loading.</p> : null}
        </>
      )}

      {/* One decision at a time: the wallets are an alternative to the address, not a
          second thing to read while a code is in flight. */}
      {/* The wallet row is an alternative to the address, so it only exists when the address is
          not the path. It used to render whenever no extension was found, which is the normal
          case in a mobile browser: the sheet offered an email field, then told the reader "No
          wallet on this device. Install one, then reload." under it. That reads as a verdict on
          the sheet they are looking at, not on one row of it. */}
      {stage === "email" && (withWallet.length > 0 || !emailLoginOn) ? (
        <div className="mt-5 border-t border-line pt-3">
          {emailLoginOn && withWallet.length ? (
            <p className="label pb-1 text-dim">Or a wallet on this device</p>
          ) : null}
          {withWallet.length ? (
            withWallet.map((w) => (
              <button
                key={w.name}
                type="button"
                onClick={async () => {
                  setError(null);
                  try {
                    await connect(w);
                    onClose?.();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Connection failed.");
                  }
                }}
                className="row-press flex h-11 w-full items-center text-left text-[13px] text-ink"
              >
                {w.name}
              </button>
            ))
          ) : (
            <p className="pt-1 text-[11px] leading-relaxed text-dim">
              No wallet on this device, and email sign-in is turned off. Install a wallet, then
              reload.
            </p>
          )}
          {error ? <p className="pt-2 text-[11px] leading-relaxed text-no">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState, useSyncExternalStore, type ComponentType } from "react";
import { useWallet } from "@/lib/wallet";
import { useCdpReady } from "@/lib/cdp-status";
import { CDP_ENABLED } from "@/lib/cdp-config";

type SignInStage = "email" | "code" | "in";

type SignInProps = { onDone?: () => void; onStep?: (step: SignInStage) => void };

/** The SDK's own wallet is what the email flow creates, so it is not a row to pick. */
const isCdpWallet = (features: Record<string, unknown>) => features["cdp:"] === true;

/**
 * The wallets that carry a browser of their own.
 *
 * A phone browser cannot install an extension, so "install a wallet, then reload" is a sentence
 * nobody on a Samsung or an iPhone can act on. These two open the same page inside the app, where
 * the wallet is registered on the Wallet Standard and this panel connects on arrival. Both keep the
 * full URL and the referring origin: the deep link lands on the screen the reader was looking at,
 * not on a home page.
 */
const QUERY = "(pointer: coarse)";
const subscribePointer = (onChange: () => void) => {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const isCoarsePointer = () => window.matchMedia(QUERY).matches;
const notAPhone = () => false;

const WALLETS_WITH_A_BROWSER = [
  { name: "Phantom", browse: (url: string, ref: string) => `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}` },
  { name: "Solflare", browse: (url: string, ref: string) => `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}` },
] as const;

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
  // A coarse pointer is the honest test for a thumb rather than a mouse. Read from the media query
  // through an external store rather than copied into state, so the server's answer (never a phone)
  // and the browser's answer cannot disagree in a way that repaints twice.
  const phone = useSyncExternalStore(subscribePointer, isCoarsePointer, notAPhone);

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

  // Where a wallet should reopen. Read at render; only reachable once `phone` is true, which is
  // after mount, so it never runs on the server.
  const here = typeof window === "undefined" ? "" : window.location.href;
  const ref = typeof window === "undefined" ? "" : window.location.origin;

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
          ) : phone ? (
            <>
              <p className="label pb-1 text-dim">Or open this page in a wallet</p>
              {WALLETS_WITH_A_BROWSER.map((wallet) => (
                <a
                  key={wallet.name}
                  href={wallet.browse(here, ref)}
                  className="row-press flex h-11 w-full items-center text-left text-[13px] text-ink"
                >
                  {wallet.name}
                </a>
              ))}
              <p className="pt-1 text-[11px] leading-relaxed text-dim">
                It reopens this page inside the wallet, and connecting is one tap from there.
              </p>
            </>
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

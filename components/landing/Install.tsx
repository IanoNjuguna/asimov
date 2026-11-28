"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Sheet } from "@/components/Sheet";

/**
 * Whether an Android build exists to download yet.
 *
 * It does not. The APK is the last mile of the mobile story and no image has been
 * signed, so the button is disabled and says why instead of pointing at a 404. Flip
 * this to true, drop the file at `public/asimov.apk`, and the anchor below takes
 * over with no other change.
 */
const APK_PUBLISHED = false;
const APK_HREF = "/asimov.apk";

type Platform = "android" | "ios" | "other";

/**
 * iPadOS 13 and later report a desktop Safari user agent, so a Mac-shaped string
 * with more than one touch point is an iPad, not a laptop.
 */
function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  ) {
    return "ios";
  }
  return "other";
}

/**
 * Nothing to subscribe to: a user agent does not change while the page is open.
 */
const subscribeToNothing = () => () => {};

const STEPS: Record<Platform, { title: string; steps: string[]; note: string }> = {
  ios: {
    title: "Add Asimov to your home screen",
    steps: [
      "Open this page in Safari. Chrome and Firefox on iOS cannot install an app.",
      "Tap the Share button, the square with an arrow leaving it.",
      "Choose Add to Home Screen, then Add.",
    ],
    note: "iOS has no app download. The icon this creates opens Asimov full screen, without a browser bar, and keeps you signed in.",
  },
  android: {
    title: "Install Asimov on this phone",
    steps: [
      "Open this page in Chrome.",
      "Tap the three-dot menu, then Install app.",
      "Confirm, and it lands on your home screen.",
    ],
    note: "An APK for Android is not published yet. Chrome's install is the same app: full screen, icon on the home screen, no browser bar.",
  },
  other: {
    title: "Install Asimov",
    steps: [
      "Open this page on your phone.",
      "In Safari, Share then Add to Home Screen.",
      "In Chrome, the three-dot menu then Install app.",
    ],
    note: "The installed app opens full screen and keeps one session. The web app works now, on this machine, with nothing to install.",
  },
};

/**
 * The three doors, in the order the page argues for them: Android, iPhone, and the
 * web app for everyone else. Two of them are equal, and the web app is the loud one,
 * because it is the one that works this second on the device the reader is holding.
 */
export function Install() {
  // The user agent is not on the server, so the client value arrives through
  // useSyncExternalStore: server and hydration render "other", then React reads the
  // real one. An effect that called setState would do the same thing with an extra
  // render and a lint error; a useState initialiser would read the UA while the
  // server renders "other" and produce a hydration mismatch.
  const platform = useSyncExternalStore(
    subscribeToNothing,
    detectPlatform,
    () => "other" as Platform,
  );
  const [showSteps, setShowSteps] = useState(false);

  const sheet = STEPS[platform];

  return (
    <div className="mt-7 max-w-[420px]">
      <div className="grid grid-cols-2 gap-2">
        {APK_PUBLISHED ? (
          <a
            href={APK_HREF}
            download
            className="row-press border border-line bg-canvas px-3.5 py-3 active:bg-surface"
          >
            <PlatformButton label="Android" action="Download APK" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            aria-describedby="apk-note"
            className="cursor-not-allowed border border-line bg-canvas px-3.5 py-3 text-left opacity-50"
          >
            <PlatformButton label="Android" action="Download APK" note="Soon" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowSteps(true)}
          aria-haspopup="dialog"
          className="row-press border border-line bg-canvas px-3.5 py-3 text-left active:bg-surface"
        >
          <PlatformButton label="iPhone" action="Download PWA" />
        </button>
      </div>

      <Link
        href="/markets"
        className="row-press plate mt-2 flex items-center justify-center gap-2 py-3.5 active:opacity-90"
      >
        <span className="label-lg">Launch app</span>
        <span aria-hidden className="text-[13px] leading-none">
          →
        </span>
      </Link>

      <p id="apk-note" className="mt-2.5 text-[11px] leading-[1.5] text-dim">
        The Android APK is not published yet, so that button is off. The web app and the home
        screen install both work today.
      </p>

      <Sheet open={showSteps} onClose={() => setShowSteps(false)} labelledBy="install-title">
        <h2 id="install-title" className="text-[16px] font-semibold leading-snug text-ink">
          {sheet.title}
        </h2>
        <ol className="mt-3 space-y-2">
          {sheet.steps.map((step, i) => (
            <li key={i} className="flex gap-2.5 text-[13px] leading-[1.5] text-muted">
              <span className="tnum mt-px shrink-0 font-mono text-[11px] text-dim">
                {String(i + 1).padStart(2, "0")}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className="mt-3 border-t border-line pt-3 text-[11px] leading-[1.5] text-dim">
          {sheet.note}
        </p>
        <button
          type="button"
          onClick={() => setShowSteps(false)}
          className="plate mt-4 w-full py-3"
        >
          <span className="label">Got it</span>
        </button>
      </Sheet>
    </div>
  );
}

/** Two lines per door: who it is for, then what the tap does. */
function PlatformButton({
  label,
  action,
  note,
}: {
  label: string;
  action: string;
  note?: string;
}) {
  return (
    <>
      <span className="flex items-center gap-1.5">
        <span className="label text-[9px] text-dim">{label}</span>
        {note ? <span className="label text-[8px] text-dim">{note}</span> : null}
      </span>
      <span className="mt-1.5 block text-[13px] font-semibold leading-none text-ink">
        {action}
      </span>
    </>
  );
}

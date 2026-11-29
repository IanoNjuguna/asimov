"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Sheet } from "@/components/Sheet";

/**
 * One door in, one door back.
 *
 * There used to be two platform doors, Android and iPhone, and neither was true on a
 * laptop: a PWA installs in Chrome and Edge on Windows, macOS and Linux, in Chrome on
 * Android, and in Safari 17 on macOS 14. The device was never the variable, the browser
 * was, so the page stopped asking the reader to work it out.
 *
 * The second door used to say "Sign in" too, until sign-in moved into the masthead where it
 * belongs on every screen. Two identical words a thumb apart made the pair look like a
 * mistake, so this one became the other thing a stranger can do without an account: browse.
 *
 * The tap does one of three things, in this order:
 *
 *   1. Already installed (running standalone): no install control at all, Sign in takes
 *      the solid slot.
 *   2. Chromium has offered its prompt: one gesture, the browser's own install dialog.
 *   3. Anything else: the sheet, with the step for the browser the reader is actually in,
 *      including the three that cannot install at all.
 */

type PromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: string }>;
};

type InstallState = { canPrompt: boolean; installed: boolean };

// One reading per tab, shared by every subscriber and started on the first one. Module
// state rather than useState because the prompt event arrives outside React and because
// a setState inside an effect body is exactly what the lint rule forbids.
let deferred: PromptEvent | null = null;
let installed = false;
let started = false;
let snapshot: InstallState = { canPrompt: false, installed: false };
const listeners = new Set<() => void>();

function publish() {
  snapshot = { canPrompt: deferred !== null, installed };
  listeners.forEach((listener) => listener());
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    // Chrome only offers this when the app meets its criteria, and the default is to
    // show a mini-infobar. Keeping the event lets the tap be the thing that installs.
    event.preventDefault();
    deferred = event as PromptEvent;
    publish();
  });

  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    publish();
  });

  if (window.matchMedia("(display-mode: standalone)").matches) {
    installed = true;
    publish();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

const readInstall = () => snapshot;
const serverInstall = { canPrompt: false, installed: false };
const serverSnapshot = () => serverInstall;

async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;

  try {
    await event.prompt();
    const choice = await event.userChoice;
    deferred = null;
    publish();
    return choice?.outcome === "accepted";
  } catch {
    // A prompt that cannot run, because the call did not come from a real gesture or because
    // the browser retired the event, is not an error to show. The caller falls through to the
    // steps, so the tap always produces something, and the event is kept in case a real tap
    // still works.
    return false;
  }
}

type Place = "ios" | "macos-safari" | "android" | "firefox-windows" | "firefox" | "other";

/**
 * Where the reader actually is. iPadOS reports a Mac user agent, so a Mac-shaped string
 * with more than one touch point is an iPad. Chrome and Edge also carry "Safari" in their
 * user agents, which is why the Safari branch excludes them.
 */
function detectPlace(): Place {
  const ua = navigator.userAgent;
  const iPad = /macintosh/i.test(ua) && navigator.maxTouchPoints > 1;

  if (/iphone|ipad|ipod/i.test(ua) || iPad) return "ios";
  if (/android/i.test(ua)) return "android";
  if (/firefox|fxios/i.test(ua)) return /windows/i.test(ua) ? "firefox-windows" : "firefox";
  if (/macintosh/i.test(ua) && /safari/i.test(ua) && !/chrome|chromium|edg/i.test(ua)) {
    return "macos-safari";
  }
  return "other";
}

/** A user agent does not change while the page is open, so there is nothing to subscribe to. */
const subscribeToNothing = () => () => {};

const STEPS: Record<Place, { title: string; steps: string[]; note: string }> = {
  ios: {
    title: "Add Asimov to your home screen",
    steps: [
      "Open this page in Safari. Chrome and Firefox on iOS cannot install an app.",
      "Tap the Share button, the square with an arrow leaving it.",
      "Choose Add to Home Screen, then Add.",
    ],
    note: "iOS has no install download. The icon this creates opens Asimov full screen, without a browser bar.",
  },
  "macos-safari": {
    title: "Add Asimov to your Dock",
    steps: [
      "With this page open in Safari, choose File in the menu bar.",
      "Choose Add to Dock, then Add.",
    ],
    note: "The Dock app opens in its own window with its own cookies, so you stay signed in there.",
  },
  android: {
    title: "Install Asimov on this phone",
    steps: [
      "Open this page in Chrome. If you already are, the prompt may have been dismissed before.",
      "Tap the three-dot menu, then Add to Home screen.",
      "Confirm, and it lands on your home screen.",
    ],
    note: "Chrome's install is the same app: full screen, its own icon, no browser bar.",
  },
  "firefox-windows": {
    title: "Pin Asimov to your taskbar",
    steps: [
      "In Firefox 143 or later, click the web apps button in the address bar.",
      "Asimov opens in a simplified window, pinned to the taskbar.",
    ],
    note: "Firefox web apps are a Windows feature and keep your normal profile, so you stay signed in.",
  },
  firefox: {
    title: "Firefox cannot install Asimov here",
    steps: [
      "Firefox installs web apps on Windows only. There is no install on macOS or Linux.",
      "Asimov works in this tab with nothing installed.",
    ],
    note: "If you want it as an app, open this page in Chrome or Edge and use the install icon in the address bar.",
  },
  other: {
    title: "Install Asimov",
    steps: [
      "Chrome, Edge and Brave put an install icon in the address bar, to the right of the URL.",
      "On a phone: the three-dot menu, then Install app on Android, or Share then Add to Home Screen on iOS.",
    ],
    note: "The installed app opens full screen, with its own icon and no browser bar.",
  },
};

/** Solid plate for the action the page is asking for, hairline for the one for people who already have it. */
const SOLID =
  "row-press plate flex min-h-[56px] w-full items-center justify-center px-3.5 text-center transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

/**
 * Hairline door: the same corner as the solid one, because the two sit side by side and
 * share a geometry. `.plate` carries the surface corner, so the outline has to say it
 * itself or the pair reads as one rounded button beside one hard square.
 */
const OUTLINE =
  "row-press rounded-md flex min-h-[56px] w-full items-center justify-center border border-line bg-canvas px-3.5 text-center transition-colors duration-150 hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

export function Install() {
  const place = useSyncExternalStore(subscribeToNothing, detectPlace, () => "other" as Place);
  const { canPrompt, installed } = useInstall();
  const [showSteps, setShowSteps] = useState(false);

  const sheet = STEPS[place];

  const install = async () => {
    if (canPrompt) {
      const accepted = await promptInstall();
      if (accepted) return;
      // A dismissed prompt is not an error. Fall through to the steps, which do the same
      // thing by hand, rather than leaving the tap with no visible result.
    }
    setShowSteps(true);
  };

  return (
    <div className="max-w-[420px]">
      <div className={installed ? "" : "grid grid-cols-2 gap-2"}>
        {installed ? null : (
          <button
            type="button"
            onClick={install}
            aria-haspopup="dialog"
            className={SOLID}
          >
            <span className="label-lg">Install app</span>
          </button>
        )}

        <Link href="/markets" className={installed ? SOLID : OUTLINE}>
          <span className="label-lg">Browse</span>
        </Link>
      </div>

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
          className="plate mt-4 min-h-[44px] w-full py-3 transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <span className="label">Got it</span>
        </button>
      </Sheet>
    </div>
  );
}

/** The browser's install state, which only exists on the client. */
function useInstall(): InstallState {
  return useSyncExternalStore(subscribe, readInstall, serverSnapshot);
}

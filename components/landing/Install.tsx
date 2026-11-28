"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Sheet } from "@/components/Sheet";

/** The event Chrome fires when the app qualifies for install. Not in the DOM lib yet. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/**
 * Chrome hands over an install prompt once, and only after it decides the app qualifies. Hold the
 * event and call it from the reader's tap: calling `prompt()` outside a gesture is ignored. If it
 * never arrives (Firefox, Safari, or Chrome mid-evaluation) the door falls back to the steps sheet,
 * which is the same install done by hand.
 */
function useInstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const prompt = useCallback(async () => {
    if (!event) return false;
    await event.prompt();
    const choice = await event.userChoice;
    setEvent(null);
    return choice.outcome === "accepted";
  }, [event]);

  return { canPrompt: event !== null, installed, prompt };
}

/**
 * One shape for both platform doors: a 56px target, a hairline that brightens on
 * hover, and a focus ring drawn OUTSIDE the border so it never doubles up with it.
 * The ring is the one accent, which clears 3:1 on both the canvas and the plate,
 * and it is a ring rather than a colour change because a colour change disappears
 * when the element is already that colour.
 */
const DOOR =
  "row-press flex min-h-[56px] flex-col justify-center border border-line bg-canvas px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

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
    note: "Chrome installs the same app you are looking at: full screen, icon on the home screen, no browser bar. If the prompt never appears, the menu route above always works.",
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
  const { canPrompt, installed, prompt } = useInstallPrompt();

  const sheet = STEPS[platform];

  // Android's door is the install itself when Chrome has offered the prompt, and the hand-install
  // steps when it has not. Either way the tap does something; the old disabled APK door did not.
  const handleAndroid = async () => {
    if (canPrompt) {
      try {
        const accepted = await prompt();
        if (accepted) return;
      } catch {
        // A dismissed or rejected prompt is not an error the reader should see; fall through to
        // the hand-install steps, which do the same thing.
      }
    }
    setShowSteps(true);
  };

  return (
    <div className="max-w-[420px]">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleAndroid}
          aria-label={
            installed ? "Asimov is installed on this device" : "Install Asimov on this device"
          }
          className={`${DOOR} hover:border-muted active:bg-surface`}
        >
          <PlatformButton
            label="Android"
            action={installed ? "Installed" : "Download PWA"}
            note={installed ? undefined : canPrompt ? undefined : "Chrome"}
          />
        </button>

        <button
          type="button"
          onClick={() => setShowSteps(true)}
          aria-haspopup="dialog"
          className={`${DOOR} hover:border-muted active:bg-surface`}
        >
          <PlatformButton label="iPhone" action="Download PWA" />
        </button>
      </div>

      <Link
        href="/markets"
        className="row-press plate mt-2 flex min-h-[44px] items-center justify-center gap-2 py-4 transition-opacity duration-150 hover:opacity-90 active:opacity-90"
      >
        <span className="label-lg">Launch app</span>
        <span aria-hidden className="text-[13px] leading-none">
          →
        </span>
      </Link>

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

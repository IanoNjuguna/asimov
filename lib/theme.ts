"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Which printing the reader is looking at.
 *
 * "auto" is not a third palette: it is the absence of a choice, meaning the OS decides, which is
 * what a phone expects and what the app shipped with. Light and dark are a stored choice, and the
 * attribute on `<html>` is the whole state: CSS reads it, and nothing else has to know.
 *
 * `?theme=` is honoured for one page load and never stored. A demo link should open in the
 * printing it was filmed in without deciding anything for the phone that opens it.
 */
export type ThemeChoice = "auto" | "light" | "dark";

export const THEME_KEY = "asimov.theme";

const EVENT = "asimov:theme";

const VALID: readonly ThemeChoice[] = ["auto", "light", "dark"];

const isChoice = (value: unknown): value is ThemeChoice =>
  typeof value === "string" && (VALID as readonly string[]).includes(value);

export function themeFromUrl(search: string): ThemeChoice | null {
  const value = new URLSearchParams(search).get("theme");
  return isChoice(value) && value !== "auto" ? value : null;
}

export function storedTheme(): ThemeChoice {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return isChoice(value) ? value : "auto";
  } catch {
    // A private window with storage disabled is not an error worth a message.
    return "auto";
  }
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "auto") delete root.dataset.theme;
  else root.dataset.theme = choice;
}

export function rememberTheme(choice: ThemeChoice) {
  applyTheme(choice);
  try {
    if (choice === "auto") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storing is a convenience: failing it only costs the choice on the next load.
  }
}

/** What is on screen right now, which on a `?theme=` load is the parameter rather than the choice. */
function shown(): ThemeChoice {
  const value = document.documentElement.dataset.theme;
  return value === "light" || value === "dark" ? value : "auto";
}

function subscribe(onChange: () => void) {
  // Another tab is the only way the stored choice changes without this one knowing.
  const onStorage = () => {
    applyTheme(storedTheme());
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The DOM attribute is the store, read through useSyncExternalStore rather than copied into state.
 * A copy would need an effect to seed it, and an effect that sets state on mount is a cascading
 * render for a value that is already correct on the document.
 */
export function useTheme(): { choice: ThemeChoice; set: (next: ThemeChoice) => void } {
  const choice = useSyncExternalStore(subscribe, shown, () => "auto" as ThemeChoice);

  const set = useCallback((next: ThemeChoice) => {
    rememberTheme(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { choice, set };
}

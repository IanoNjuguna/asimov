"use client";

import { useEffect } from "react";

/**
 * Registers the worker that makes the app installable.
 *
 * Production only. In development the worker would sit in front of every navigation
 * and hand back a stale page after each edit, which reads as a broken dev server, and
 * the offline path is not a thing anyone is testing while the compiler is running.
 *
 * Registered on `load` so the download never competes with the first paint, and a
 * failure is swallowed: a browser that refuses the worker (an insecure origin, a
 * private mode) must still get a working app.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Installability is a bonus, not a requirement: the app runs without it.
      });
    };

    if (document.readyState === "complete") {
      register();
      return;
    }

    window.addEventListener("load", register);
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}

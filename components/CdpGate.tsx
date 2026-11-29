"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

// The CDP SDK is a real payload, and it is only worth paying for when the flag is on.
// `ssr: false` keeps it out of the server render and out of the initial bundle; with the
// flag off the chunk is never requested, so nothing about Coinbase reaches the browser.
const CdpProvider = dynamic(() => import("./CdpProvider"), { ssr: false });

export function CdpGate({ children }: { children: ReactNode }) {
  if (process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET !== "true" || !process.env.NEXT_PUBLIC_CDP_PROJECT_ID) {
    return <>{children}</>;
  }
  return <CdpProvider>{children}</CdpProvider>;
}

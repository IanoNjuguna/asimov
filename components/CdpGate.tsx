"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";

// The CDP SDK is a real payload, and it is only worth paying for when the flag is on.
// Loaded through `import()` in an effect rather than `next/dynamic`: Next 16 refuses
// `ssr: false` inside a segment it validates as instant, and this layout is one. The
// effect form is also more honest — browser only, after mount, never during a render.
const enabled =
  process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET === "true" && Boolean(process.env.NEXT_PUBLIC_CDP_PROJECT_ID);

export function CdpGate({ children }: { children: ReactNode }) {
  const [Provider, setProvider] = useState<ComponentType<{ children: ReactNode }> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void import("./CdpProvider").then((mod) => {
      if (alive) setProvider(() => mod.default);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Flag off, or the chunk has not landed yet: the app renders exactly as it did
  // before this feature existed.
  if (!enabled || !Provider) return <>{children}</>;
  return <Provider>{children}</Provider>;
}

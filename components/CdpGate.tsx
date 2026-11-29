"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Boundary } from "./Boundary";
import { CdpStatusContext } from "@/lib/cdp-status";

// The CDP SDK is a real payload, and it is only worth paying for when the flag is on.
// Loaded through `import()` in an effect rather than `next/dynamic`: Next 16 refuses
// `ssr: false` inside a segment it validates as instant, and this layout is one. The
// effect form is also more honest — browser only, after mount, never during a render.
const enabled =
  process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET === "true" && Boolean(process.env.NEXT_PUBLIC_CDP_PROJECT_ID);

export function CdpGate({ children }: { children: ReactNode }) {
  const [Provider, setProvider] = useState<ComponentType<{ children: ReactNode }> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;

    // One probe before mounting: if this origin cannot talk to the CDP API, the provider
    // would still render and then throw "Failed to fetch" from inside vendor code, where
    // no boundary of ours can catch it. Cheaper and calmer to not mount it at all.
    const projectId = process.env.NEXT_PUBLIC_CDP_PROJECT_ID;
    void (async () => {
      try {
        await fetch(`https://api.cdp.coinbase.com/platform/v2/embedded-wallet-api/projects/${projectId}/config`, {
          mode: "cors",
          cache: "no-store",
        });
      } catch {
        if (alive) {
          console.info("[cdp] unreachable from this origin; email login hidden. Check the project's domain allowlist.");
          setFailed(true);
        }
        return;
      }
      try {
        const mod = await import("./CdpProvider");
        if (alive) setProvider(() => mod.default);
      } catch {
        if (alive) setFailed(true);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // The context says whether the email door is real. The picker lives outside the
  // provider, so it has to ask instead of assuming, and leave the row out when the
  // provider never mounted. A row that throws on tap is worse than no row.
  if (!enabled || !Provider || failed) {
    return <CdpStatusContext.Provider value={false}>{children}</CdpStatusContext.Provider>;
  }

  return (
    <CdpStatusContext.Provider value>
      <Boundary
        fallback={<CdpStatusContext.Provider value={false}>{children}</CdpStatusContext.Provider>}
        onError={() => setFailed(true)}
      >
        <Provider>{children}</Provider>
      </Boundary>
    </CdpStatusContext.Provider>
  );
}

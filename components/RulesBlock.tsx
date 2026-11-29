"use client";

import { useRef, useState } from "react";
import { splitRules } from "@/lib/options";

/**
 * The rules, as the two tiers they are: the sentence that decides a side, and the rest of the
 * venue's legal text behind a disclosure.
 *
 * The page arrives holding the first paragraph of every outcome, because that is the only part
 * it draws. The remaining paragraphs are 45 KB of the 54 KB it would cost to carry all of them
 * for a 55-outcome event, so they are fetched when the disclosure is opened. A reader who never
 * opens it never pays for it, and the swap never waits on it.
 */
export function RulesBlock({ marketId, lead, hasMore }: { marketId: string; lead: string; hasMore: boolean }) {
  const [loaded, setLoaded] = useState<{ marketId: string; rest: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  // A disclosure can report `toggle` more than once for one open; one request is enough.
  const busy = useRef(false);

  const rest = loaded?.marketId === marketId ? loaded.rest : null;

  const toggle = (next: boolean) => {
    if (!next || rest || failed || busy.current) return;
    busy.current = true;

    void (async () => {
      try {
        const res = await fetch(`/api/rules?id=${encodeURIComponent(marketId)}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { rulesPrimary: string };
        setLoaded({ marketId, rest: splitRules(body.rulesPrimary).rest });
      } catch {
        setFailed(true);
      } finally {
        busy.current = false;
      }
    })();
  };

  return (
    <section className="mx-4 mt-6 border-t border-line pt-4 pb-6">
      <h2 className="label text-dim">resolution</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">{lead}</p>

      {hasMore ? (
        <details className="mt-2" onToggle={(e) => toggle((e.currentTarget as HTMLDetailsElement).open)}>
          <summary className="label cursor-pointer text-dim">full rules</summary>
          {rest ? (
            <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-muted">
              {rest.join("\n\n")}
            </p>
          ) : (
            // The paragraph's own shape while it resolves, so opening does not jump the page.
            <div className="mt-2 space-y-1.5">
              <div className="breathe h-[13px] w-full bg-surface" />
              <div className="breathe h-[13px] w-4/5 bg-surface" />
            </div>
          )}
        </details>
      ) : null}
    </section>
  );
}

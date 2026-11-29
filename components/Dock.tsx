"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { BarChart } from "@/components/icons/BarChart";
import { Crown } from "@/components/icons/Crown";
import { Rocket } from "@/components/icons/Rocket";
import { Wallet } from "@/components/icons/Wallet";
import { useOpenPositionCount } from "@/lib/positions";

// Four slots, and the middle one is Explore: the other catalogue is a destination, so it takes the
// raised tile. Create has no slot of its own any more, because the tile's screen owns that action
// in its own masthead and two doors to one form is a decision the reader has to make for nothing.
//
// With the fifth cell gone the bar breathes: four cells across 320px at the narrowest phone, and
// the anchor tile clears its neighbours by a wide margin instead of four pixels a side.
type Slot = {
  href: string;
  label: string;
  Icon: (props: { className?: string }) => ReactElement;
  anchor?: boolean;
};

const SLOTS: Slot[] = [
  { href: "/markets", label: "Markets", Icon: BarChart },
  { href: "/leaderboard", label: "Board", Icon: Crown },
  { href: "/explore", label: "Explore", Icon: Rocket, anchor: true },
  { href: "/portfolio", label: "Portfolio", Icon: Wallet },
];

/**
 * A dock, not a footer: inset from the edges, floating over the content, glyph first
 * and the word small under it. Active slot takes the spot ink, with the dot under it
 * the way a dock marks the running app.
 */
export function Dock() {
  const path = usePathname();
  const open = useOpenPositionCount();

  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-[520px] px-3 pb-[calc(10px+env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto flex items-stretch border border-line rounded-md bg-surface/95 backdrop-blur">
          {SLOTS.map(({ href, label, Icon, anchor }) => {
            // A market screen is still the Markets tab: the dock marks the section
            // it belongs to, not the exact path. Create belongs to Explore, since that is
            // where its door is now.
            const on =
              href === "/markets"
                ? path === "/markets" || path.startsWith("/m/")
                : href === "/explore"
                  ? path.startsWith("/explore") || path.startsWith("/create")
                  : path.startsWith(href);
            const badge =
              href === "/portfolio" && open > 0 ? (open > 99 ? "99+" : String(open)) : null;

            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? "page" : undefined}
                className={[
                  "relative flex flex-1 flex-col items-center gap-1 py-2",
                  on ? "text-signal" : "text-dim",
                ].join(" ")}
              >
                {anchor ? (
                  <span
                    className={[
                      "-mt-5 grid h-11 w-11 place-items-center rounded-[8px] border",
                      on ? "border-signal bg-signal text-canvas" : "border-line bg-raised text-ink",
                      // The ring is the page's ground, not the bar's, so the tile lifts off the
                      // bar instead of merging into it.
                      "shadow-[0_0_0_3px_var(--color-canvas),0_6px_16px_rgba(0,0,0,0.4)]",
                    ].join(" ")}
                  >
                    <Icon className="h-[20px] w-[20px]" />
                  </span>
                ) : (
                  <span className="relative">
                    <Icon className="h-[22px] w-[22px]" />
                    {badge ? (
                      <span className="tnum absolute -right-2.5 -top-1.5 min-w-[15px] rounded-[2px] bg-ink px-1 text-center font-mono text-[9px] font-semibold leading-[15px] text-canvas">
                        {badge}
                      </span>
                    ) : null}
                  </span>
                )}

                <span className="label whitespace-nowrap text-[9px] text-current">{label}</span>

                <span
                  className={["h-[3px] w-[3px]", on ? "bg-signal" : "bg-transparent"].join(" ")}
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

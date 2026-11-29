"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart } from "@/components/icons/BarChart";
import { Crown } from "@/components/icons/Crown";
import { HammerAndWrench } from "@/components/icons/HammerAndWrench";
import { Wallet } from "@/components/icons/Wallet";
import { useOpenPositionCount } from "@/lib/positions";

// Create sits last with the build glyph: the set has no plain plus, and "make a market" is closer
// to hammer and wrench than to an add button anyway. Four slots put the board beside the markets,
// because both are browsing, and leave the one task at the edge.
const SLOTS = [
  { href: "/markets", label: "Markets", Icon: BarChart },
  { href: "/leaderboard", label: "Board", Icon: Crown },
  { href: "/portfolio", label: "Portfolio", Icon: Wallet },
  { href: "/create", label: "Create", Icon: HammerAndWrench },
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
          {SLOTS.map(({ href, label, Icon }) => {
            // A market screen is still the Markets tab: the dock marks the section
            // it belongs to, not the exact path.
            const on =
              href === "/markets"
                ? path === "/markets" || path.startsWith("/m/")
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
                <span className="relative">
                  <Icon className="h-[22px] w-[22px]" />
                  {badge ? (
                    <span className="tnum absolute -right-2.5 -top-1.5 min-w-[15px] rounded-[2px] bg-ink px-1 text-center font-mono text-[9px] font-semibold leading-[15px] text-canvas">
                      {badge}
                    </span>
                  ) : null}
                </span>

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

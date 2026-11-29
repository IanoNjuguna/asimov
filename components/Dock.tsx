"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { BarChart } from "@/components/icons/BarChart";
import { Crown } from "@/components/icons/Crown";
import { HammerAndWrench } from "@/components/icons/HammerAndWrench";
import { Rocket } from "@/components/icons/Rocket";
import { Wallet } from "@/components/icons/Wallet";
import { useOpenPositionCount } from "@/lib/positions";

// Five slots, and the middle one is Explore: the other catalogue is a destination, so it takes the
// raised tile.
//
// Create is the fifth, and Explore's masthead gave up its copy of the same door in the same change.
// A slot is the way in, so the form is one tap from every screen and the reader never has to choose
// between two buttons that open it.
//
// Measured at 320 wide, the narrowest phone this ships to: five cells are 59px, the widest label
// (PORTFOLIO) is 51px there at the size `.label-dock` gives it, and the tightest pair of labels has
// 13px between them. The anchor tile is 44px plus a 3px ring, which leaves it about 4px clear of
// its neighbours.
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
        {/* Translucent, and no border. The fill plus a hairline plus a blur was three devices doing
            one job: separation. At 84% of the raised surface the feed reads through and the blur
            does the rest, which is what makes a bar at the bottom of the page look like it is
            floating over it rather than sitting on it. The border went with it: two edges saying
            the same thing made the light printing a cream plate with a drawn outline around a
            cream page.
            Raised, not surface: surface/84 on the dark page is a 1.5% step, which measured as a
            bar with no edge at all, and 12px of blur rather than 8 because the row text under the
            bar was still legible through the fill. */}
        <div className="pointer-events-auto flex items-stretch rounded-md bg-raised/84 backdrop-blur-md">
          {SLOTS.map(({ href, label, Icon, anchor }) => {
            // A market screen is still the Markets tab: the dock marks the section it belongs to,
            // not the exact path.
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
                {anchor ? (
                  <span
                    className={[
                      "-mt-5 grid h-11 w-11 place-items-center rounded-[8px] border",
                      on ? "border-signal bg-signal-fill text-canvas" : "border-line bg-raised text-ink",
                      // The ring is the page's ground, not the bar's, so the tile lifts off the
                      // bar instead of merging into it.
                      "shadow-[0_0_0_3px_var(--color-canvas),0_6px_16px_var(--sh-lift)]",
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

                <span className="label label-dock whitespace-nowrap text-current">{label}</span>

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

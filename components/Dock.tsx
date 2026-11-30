"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { BarChart } from "@/components/icons/BarChart";
import { Crown } from "@/components/icons/Crown";
import { Wallet } from "@/components/icons/Wallet";
import { useOpenPositionCount } from "@/lib/positions";

// A capsule, three equal slots, and one filled tablet that slides to the slot you are on.
//
// AllTrails is the reference: the destination you are in takes a dark stadium behind icon and word,
// everything else stays dim, and no slot is raised above the others. The tablet is one element
// positioned by index, not a background per slot, so moving between sections reads as travel
// instead of a light turning on. CSS transform only: no animation library, and the transition is
// dropped under prefers-reduced-motion.
//
// It carried five. Create and Explore were both the other catalogue, and the catalogue is gone: two
// doors were removed rather than left opening onto a screen that no longer exists. Three slots is
// what this app has that it can actually show.
//
// Measured at 320 wide, the narrowest phone this ships to: the content box is 288px after the 12px
// page inset and the 6px padding, so a slot is 92px, which leaves every label inside its tablet with
// room to spare.
type Slot = {
  href: string;
  label: string;
  Icon: (props: { className?: string }) => ReactElement;
};

const SLOTS: Slot[] = [
  { href: "/markets", label: "Markets", Icon: BarChart },
  { href: "/leaderboard", label: "Board", Icon: Crown },
  { href: "/portfolio", label: "Portfolio", Icon: Wallet },
];

export function Dock() {
  const path = usePathname();
  const open = useOpenPositionCount();

  // A market screen is still the Markets tab: the dock marks the section it belongs to, not the
  // exact path.
  const isOn = (href: string) =>
    href === "/markets" ? path === "/markets" || path.startsWith("/m/") : path.startsWith(href);
  const activeIndex = SLOTS.findIndex((slot) => isOn(slot.href));

  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-[520px] px-3 pb-[calc(10px+env(safe-area-inset-bottom))]">
        {/* Translucent on a dark page, opaque enough to read as one object, with the lift carried by
            a shadow rather than a border. The capsule has far less area than the old full-width bar,
            so 84% now reads as a hole in the page; 92% plus 12px of blur keeps the feed visible at
            the edges without showing rows through the words. */}
        <div className="pointer-events-auto relative flex rounded-[var(--radius-capsule)] bg-raised/92 p-[6px] shadow-[0_10px_30px_var(--sh-lift)] backdrop-blur-md">
          {/* The tablet sits under the labels, so the active word keeps its ink against the fill. */}
          <span
            aria-hidden
            className={[
              "pointer-events-none absolute inset-y-[6px] left-[6px] w-[calc((100%-12px)/3)] rounded-[var(--radius-capsule)] bg-ink",
              "transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
              "motion-reduce:transition-none",
              activeIndex < 0 ? "opacity-0" : "opacity-100",
            ].join(" ")}
            style={{ transform: `translateX(${Math.max(activeIndex, 0) * 100}%)` }}
          />

          {SLOTS.map(({ href, label, Icon }) => {
            const on = isOn(href);
            const badge =
              href === "/portfolio" && open > 0 ? (open > 99 ? "99+" : String(open)) : null;

            return (
              <Link
                key={href}
                href={href}
                aria-current={on ? "page" : undefined}
                className={[
                  "relative z-10 flex flex-1 flex-col items-center gap-1 rounded-[var(--radius-capsule)] py-2",
                  "transition-colors duration-200 motion-reduce:transition-none",
                  on ? "text-canvas" : "text-dim",
                ].join(" ")}
              >
                <span className="relative">
                  <Icon className="h-[21px] w-[21px]" />
                  {badge ? (
                    <span
                      className={[
                        "tnum absolute -right-2.5 -top-1.5 min-w-[15px] rounded-[2px] px-1 text-center font-mono text-[9px] font-semibold leading-[15px]",
                        // Inside the ink tablet an ink chip would disappear, so the chip inverts.
                        on ? "bg-canvas text-ink" : "bg-ink text-canvas",
                      ].join(" ")}
                    >
                      {badge}
                    </span>
                  ) : null}
                </span>

                <span className="label label-dock whitespace-nowrap text-current">{label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart } from "@/components/icons/BarChart";
import { Plus } from "@/components/icons/Plus";
import { Wallet } from "@/components/icons/Wallet";
import { useOpenPositionCount } from "@/lib/positions";

// Create sits in the middle and is the only slot wearing a plate: it is an action, not a
// destination, and the plate keeps it legible as one without redrawing the dock around it.
const SLOTS = [
  { href: "/", label: "Markets", Icon: BarChart, primary: false },
  { href: "/create", label: "Create", Icon: Plus, primary: true },
  { href: "/portfolio", label: "Portfolio", Icon: Wallet, primary: false },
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
        <div className="pointer-events-auto flex items-stretch border border-line bg-surface/95 backdrop-blur">
          {SLOTS.map(({ href, label, Icon, primary }) => {
            const on =
              href === "/" ? path === "/" || path.startsWith("/m/") : path.startsWith(href);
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
                {primary ? (
                  <span className="flex h-[22px] w-[40px] items-center justify-center plate text-canvas">
                    <Icon className="h-[14px] w-[14px]" />
                  </span>
                ) : (
                  <span className="relative">
                    <Icon className="h-[22px] w-[22px]" />
                    {badge ? (
                      <span className="tnum absolute -right-2.5 -top-1.5 min-w-[15px] bg-ink px-1 text-center font-mono text-[9px] font-semibold leading-[15px] text-canvas">
                        {badge}
                      </span>
                    ) : null}
                  </span>
                )}

                <span className="label text-[9px] text-current">{label}</span>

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

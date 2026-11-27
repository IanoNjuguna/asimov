"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Type, not icons: the reference has no pictograms, and three words fit at this size.
const TABS = [
  { href: "/", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/about", label: "About" },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[520px] items-stretch pb-[env(safe-area-inset-bottom)]">
        {TABS.map((t) => {
          const on =
            t.href === "/" ? path === "/" || path.startsWith("/m/") : path.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              className={[
                "relative flex flex-1 items-center justify-center py-[15px]",
                on ? "text-ink" : "text-dim",
              ].join(" ")}
            >
              {on ? <span className="absolute inset-x-5 top-0 h-[2px] bg-signal" /> : null}
              <span className="label-lg">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

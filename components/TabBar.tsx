"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Three slots, Create in the middle. Create is the only cell carrying a pictogram: it is an action
// rather than a destination, and the plus is the whole signal.
const TABS = [
  { href: "/", label: "Markets", action: false },
  { href: "/create", label: "Create", action: true },
  { href: "/portfolio", label: "Portfolio", action: false },
];

function Plus() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M6 1v10M1 6h10" />
    </svg>
  );
}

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
                "relative flex flex-1 flex-col items-center justify-center gap-1 py-[9px]",
                on ? "text-ink" : "text-dim",
              ].join(" ")}
            >
              {on ? <span className="absolute inset-x-5 top-0 h-[2px] bg-signal" /> : null}
              {t.action ? (
                <span
                  className={[
                    "flex h-[22px] w-[34px] items-center justify-center",
                    on ? "plate" : "border border-line",
                  ].join(" ")}
                >
                  <Plus />
                </span>
              ) : (
                // Keeps every label on one baseline. Without it the middle cell rides lower.
                <span aria-hidden className="h-[22px]" />
              )}
              <span className="label-lg">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

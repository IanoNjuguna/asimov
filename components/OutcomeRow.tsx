"use client";

/**
 * One outcome row. A button, not a link: the tap changes which outcome the page is showing,
 * not which page is on screen.
 *
 * It used to be a `<Link>` with a pending state, because the page is a Server Component and
 * every tap bought a fresh render. The event payload now crosses the boundary with the page, so
 * the sibling's title, prices and rules are already here: the swap is local, and a pending
 * state would be reporting a wait that no longer happens.
 *
 * The row keeps its exact geometry. Only the element changed, and `aria-current` moves with the
 * selection so a screen reader is told which outcome is on screen rather than which was visited.
 */
export function OutcomeRow({
  title,
  percent,
  width,
  current,
  onSelect,
}: {
  title: string;
  /** Already formatted: `pct` returns the label, and the row only right-aligns it. */
  percent: string;
  width: number;
  current: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={current || undefined}
      className="relative flex w-full items-center gap-3 px-4 py-2.5 text-left"
    >
      <span
        className={[
          "min-w-0 flex-1 truncate text-[13px]",
          current ? "font-semibold text-ink" : "text-muted",
        ].join(" ")}
      >
        {title}
      </span>

      <span className="h-[6px] w-[72px] shrink-0 bg-line" aria-hidden>
        <span
          className={["block h-full", current ? "bg-ink" : "bg-dim"].join(" ")}
          style={{ width: `${width}%` }}
        />
      </span>

      <span
        className={[
          "tnum w-[34px] shrink-0 text-right font-mono text-[13px]",
          current ? "text-ink" : "text-muted",
        ].join(" ")}
      >
        {percent}
      </span>
    </button>
  );
}

// Plus, drawn to sit with the Arcticons glyphs in the dock: same 48 grid, same 2px stroke,
// same round caps. Not copied from the set, so no licence travels with it.
export function Plus({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M24 11v26M11 24h26"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

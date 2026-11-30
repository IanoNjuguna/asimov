// Drawn here rather than taken from the set: Arcticons has no bare plus that reads at 20px in a
// raised tile, and this keeps the stroke weights the other glyphs use (48 box, 2 stroke, round caps).
export function Plus({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M24 13v22M13 24h22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

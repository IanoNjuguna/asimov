// Ours, not Arcticons: the slideshow's pause half. Two capsules rather than two rectangles, so the
// bar ends match the round caps every other glyph in the set is drawn with.
export function Pause({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M19 15v18M29 15v18"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Ours, not Arcticons: the slideshow's play half. Filled, because a control glyph is read at 14px
// and a 2px stroke at that size reads as a smudge, but stroked as well so its corners soften and
// it belongs to the same family as the rest of the set.
export function Play({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M19 14.5 35 24 19 33.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

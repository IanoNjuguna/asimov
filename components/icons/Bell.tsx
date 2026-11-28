// Arcticons-style bell, drawn to the same grid as the rest of the set: 48 box, 2px stroke,
// round caps, currentColor only.
export function Bell({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M24 7c-7 0-12.5 5.5-12.5 12.5V28L8 34.5h32L36.5 28v-8.5C36.5 12.5 31 7 24 7Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 37.5a3.5 3.5 0 0 0 7 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M24 3.5v2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

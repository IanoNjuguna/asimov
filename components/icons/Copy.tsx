// Two sheets of paper, one behind the other: the copy mark every wallet uses, drawn here so it
// carries the same 2px stroke as the rest of the set.
export function Copy({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <rect
        x="17"
        y="9"
        width="22"
        height="26"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M31 39H11a2 2 0 0 1-2-2V17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

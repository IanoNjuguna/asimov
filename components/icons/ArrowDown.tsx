// Ours, not Arcticons: drawn to the set's grammar (48 box, 2px stroke). An arrow into a tray is
// what money arriving looks like, and it is the opposite drawing to `ArrowUp`, so the pair reads
// as one control with two directions.
export function ArrowDown({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M24 9v21M15.5 22 24 30.5 32.5 22M12 39h24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

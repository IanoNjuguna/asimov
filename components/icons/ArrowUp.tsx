// The other half of `ArrowDown`: out of the tray and away.
export function ArrowUp({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M24 39V18M15.5 26.5 24 18l8.5 8.5M12 9h24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

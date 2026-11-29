// Ours, not Arcticons: a back arrow drawn to the set's grammar (48 box, 2px stroke).
export function ArrowLeft({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden focusable="false">
      <path
        d="M38 24H11M20.5 13.5 10 24l10.5 10.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

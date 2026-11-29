// The picture itself: a circle, at three sizes that are exact multiples of the 24 pixels the
// art is drawn at. That is not tidiness. A 24x24 sprite scaled to anything else resamples, and
// pixel art resampled is a smudge; at 24, 48 and 96 every pixel is a whole number of pixels.
//
// Not a client component: it holds no state, so a server render can paint a leaderboard row.

const PX: Record<number, { box: string; type: string }> = {
  24: { box: "h-6 w-6", type: "text-[10px]" },
  48: { box: "h-12 w-12", type: "text-[15px]" },
  96: { box: "h-24 w-24", type: "text-[28px]" },
};

export type AvatarSize = 24 | 48 | 96;

/**
 * A picture when there is one, and the wallet's first character when there is not. The fallback
 * is deliberate: a silhouette says "someone", a letter says which someone, and this app has
 * been drawing that letter since the account tile shipped.
 */
export function Avatar({
  imageUrl,
  label,
  size,
  className = "",
}: {
  imageUrl?: string | null;
  label: string;
  size: AvatarSize;
  className?: string;
}) {
  const scale = PX[size] ?? PX[48];

  if (imageUrl) {
    return (
      <span
        className={`${scale.box} block shrink-0 overflow-hidden rounded-full bg-surface ring-1 ring-line ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt=""
          width={size}
          height={size}
          decoding="async"
          className="h-full w-full object-cover"
          style={{ imageRendering: "pixelated" }}
        />
      </span>
    );
  }

  return (
    <span
      className={`${scale.box} ${scale.type} flex shrink-0 items-center justify-center rounded-full border border-line bg-surface font-mono leading-none text-muted ${className}`}
      aria-hidden="true"
    >
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
}

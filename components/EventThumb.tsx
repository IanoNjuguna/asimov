"use client";

/* eslint-disable @next/next/no-img-element */
// Plain img on purpose: the venue hosts its artwork on several S3 buckets and Kalshi's
// CDN, so a next/image allow-list would break a row the first time a provider moves.
// Fixed box, lazy load, and a monogram when the request fails.

import { useState } from "react";
import { thumbUrl } from "@/lib/thumb";

export function EventThumb({
  src,
  alt,
  size = 44,
  className = "",
}: {
  src?: string | null;
  alt: string;
  size?: number;
  className?: string;
}) {
  // Two chances before the monogram: the resized URL, then the venue's original. That
  // makes flipping the resize flag safe on a zone that does not have the product yet.
  const [stage, setStage] = useState<"primary" | "raw" | "failed">("primary");
  const primary = thumbUrl(src, size);
  const monogram = (alt.match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase();
  const box = { width: size, height: size };
  // Row artwork is decoration: it never competes with the title for bandwidth priority.
  const small = size <= 64;

  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-raised ${className}`}
      style={box}
      aria-hidden
    >
      {src && stage !== "failed" ? (
        <img
          src={stage === "raw" ? src : (primary ?? src)}
          alt=""
          loading="lazy"
          decoding="async"
          fetchPriority={small ? "low" : "auto"}
          width={size}
          height={size}
          onError={() => setStage((s) => (s === "primary" ? "raw" : "failed"))}
          className="fade-in h-full w-full object-cover"
        />
      ) : (
        <span className="text-[15px] font-semibold text-muted" style={{ fontSize: Math.round(size / 2.6) }}>
          {monogram}
        </span>
      )}
    </span>
  );
}

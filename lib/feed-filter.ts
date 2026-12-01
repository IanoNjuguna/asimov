"use client";

import type { CategoryKey, LensKey } from "@/lib/jup";

/**
 * The feed's two filters live in the URL and in a year-long cookie, in that order: the URL wins so
 * a shared link shows what it says, and the cookie means Markets opens on the same set you left it
 * on instead of resetting to everything.
 *
 * Both the strip and the sheet write through here, because they own one dimension each and a
 * dimension with two writers is how "I tapped All and got Sports" happens.
 */
export const CATEGORY_COOKIE = "asimov_category";
export const LENS_COOKIE = "asimov_lens";

export function remember(key: string, value: string) {
  document.cookie = `${key}=${value}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * The href for a choice. A default is written as the absence of a parameter, which is why the
 * cookie has to be set on the same tap: `/markets` with no `c` means "whatever I chose last time",
 * and that is exactly wrong when the choice just became All.
 */
export function feedHref(category: CategoryKey, lens: LensKey) {
  const params = new URLSearchParams();
  if (category !== "all") params.set("c", category);
  if (lens !== "trending") params.set("f", lens);
  const qs = params.toString();
  return qs ? `/markets?${qs}` : "/markets";
}

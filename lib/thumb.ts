/**
 * Thumbnails, and the one thing about them that matters on a phone: the venue serves
 * postage-stamp artwork at 600px and a megabyte, and the feed asks for forty of them.
 *
 * Cloudflare's Image Resizing is the fix, and it is addressed in the URL rather than in a
 * route, so nothing has to run for it: /cdn-cgi/image/<options>/<absolute source>. It only
 * answers once Image Resizing is enabled on the zone, which is why it sits behind a flag
 * instead of being on by default. With the flag off these are the raw venue URLs and the
 * app behaves exactly as before.
 *
 * Set NEXT_PUBLIC_IMAGE_RESIZE=1 and rebuild once the zone has it. A request at twice the
 * box size keeps it sharp on a 2x screen; quality 62 is invisible at 40 to 56 px.
 */

const RESIZE = process.env.NEXT_PUBLIC_IMAGE_RESIZE === "1";

export function thumbUrl(src: string | null | undefined, box: number): string | null {
  if (!src) return null;
  if (!RESIZE) return src;
  if (!/^https?:\/\//.test(src)) return src;
  // A comma or a space in the source would be read as options; encoded they are safe, but
  // Cloudflare wants the URL whole, so only the characters that break parsing are escaped.
  const safe = src.replace(/,/g, "%2C").replace(/\s/g, "%20");
  return `/cdn-cgi/image/width=${Math.round(box * 2)},quality=62,format=auto,fit=cover/${safe}`;
}

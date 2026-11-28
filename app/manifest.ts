import type { MetadataRoute } from "next";

/**
 * The installable app.
 *
 * `start_url` is `/markets`, not `/`: someone who installs this wants the feed, and
 * the landing page is the door they just came through. `display: standalone` is what
 * makes the installed icon open without a browser bar, which is the entire
 * difference between this and a bookmark.
 *
 * Two icon shapes are required. The plain one is drawn to the edge; the maskable one
 * keeps the mark inside the safe zone so Android can crop it to a circle without
 * eating the glyph. Both live in `public/icons`, generated from `app/icon.svg`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Asimov — prediction markets",
    short_name: "Asimov",
    description:
      "Live prediction markets on Solana, priced in real time. Read the odds, take a side, settle in USDC.",
    start_url: "/markets",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0a",
    theme_color: "#0b0b0a",
    categories: ["finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

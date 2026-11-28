import type { Metadata, Viewport } from "next";
import { Archivo, IBM_Plex_Mono, IBM_Plex_Sans_Condensed } from "next/font/google";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";

/**
 * Three faces, three jobs, inherited from the app's own system rather than introduced
 * beside it: one grotesque for the wordmark and headlines, one condensed grotesque for the
 * institutional labels (`.label` is built on it, so the landing's small caps and the feed's
 * are the same letterform), one mono for anything that is a number.
 *
 * The landing branch vendored Poppins and JetBrains rather than fetching from Google at
 * build time. That is a real problem with a real fix, but it is not this merge's to make:
 * globals.css on main names these three variables, and swapping the label face would
 * restyle every screen in the app. The vendored files stay in `app/fonts` (with their
 * licences) for the follow-up that removes the build-time fetch without changing the faces.
 */
const display = Archivo({ variable: "--font-display", subsets: ["latin"] });
const label = IBM_Plex_Sans_Condensed({
  variable: "--font-label-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});
const mono = IBM_Plex_Mono({
  variable: "--font-mono-plex",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// A preview is fetched by someone else's server, so the image URL has to be absolute.
// Set NEXT_PUBLIC_SITE_URL on the host; without it Next falls back to localhost.
const site = process.env.NEXT_PUBLIC_SITE_URL;

const DESCRIPTION = "Prediction markets on Solana. Prices are probabilities.";

export const metadata: Metadata = {
  title: "Asimov",
  description: DESCRIPTION,
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Asimov" },
  ...(site ? { metadataBase: new URL(site) } : {}),
  openGraph: {
    type: "website",
    siteName: "Asimov",
    title: "Asimov",
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: "Asimov", description: DESCRIPTION },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0b0a",
};

/**
 * The root is the document and nothing else: fonts, metadata, the canvas colour.
 *
 * It used to carry the phone-width column and the dock as well, which put every
 * route inside the app shell. The landing page is not inside it: it has to be
 * able to use the width of a laptop. So the shell moved to `(app)`, and this
 * file knows only about `<html>` and `<body>`.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${label.variable} ${mono.variable} antialiased`}>
      <body className="bg-canvas font-sans text-ink">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";

/**
 * Two faces, two jobs: Poppins for every word, JetBrains Mono for every number.
 *
 * Both are vendored in `app/fonts` instead of coming from `next/font/google`,
 * which fetches at build time: a build with no route to Google either fails or
 * falls back without saying so, and the bytes that shipped were not in the diff.
 * See that directory's README for provenance and licences.
 */
const poppins = localFont({
  src: [
    { path: "./fonts/poppins-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/poppins-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/poppins-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/poppins-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-poppins",
});

// Variable, so one file covers 400 through 800. Figures only.
const jetbrains = localFont({
  src: "./fonts/jetbrains-mono-var.woff2",
  weight: "400 800",
  style: "normal",
  display: "swap",
  variable: "--font-jetbrains",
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
    <html lang="en" className={`${poppins.variable} ${jetbrains.variable} antialiased`}>
      <body className="bg-canvas font-sans text-ink">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}

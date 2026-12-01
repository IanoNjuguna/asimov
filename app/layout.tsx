import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";

/**
 * Three faces, three jobs, inherited from the app's own system rather than introduced
 * beside it: one grotesque for the wordmark and headlines, one condensed grotesque for the
 * institutional labels (`.label` is built on it, so the landing's small caps and the feed's
 * are the same letterform), one mono for anything that is a number.
 *
 * All three are served from `app/fonts`, latin subset only, so a build never needs a route to
 * a font CDN and the files that ship are the files in the diff. Variable names are unchanged,
 * which is why nothing in globals.css or any component had to move for this.
 */
const display = localFont({
  src: "./fonts/archivo-var.woff2",
  variable: "--font-display",
  weight: "100 900",
  display: "swap",
});

const label = localFont({
  src: [
    { path: "./fonts/plex-cond-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plex-cond-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/plex-cond-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-label-plex",
  display: "swap",
});

const mono = localFont({
  src: [
    { path: "./fonts/plex-mono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plex-mono-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-mono-plex",
  display: "swap",
});

// A preview is fetched by someone else's server, so the image URL has to be absolute.
// Set NEXT_PUBLIC_SITE_URL on the host; without it Next falls back to localhost.
const site = process.env.NEXT_PUBLIC_SITE_URL;

/**
 * Cloudflare Web Analytics, off unless a token is set.
 *
 * No cookies, no cross-site tracking, no consent banner, which is the only kind of measurement this
 * app should ship: the alternative asks a reader to accept a wall before they can see a price.
 *
 * Optional on purpose. A build without the variable renders nothing at all rather than a beacon
 * pointing at a project that does not exist, and the token is a repository variable, not a secret:
 * it is public in the HTML by design.
 */
const beacon = process.env.NEXT_PUBLIC_CF_BEACON;

/**
 * One definition of the two sentences a link preview shows, because LinkedIn, X and the repo all
 * read the same tags.
 *
 * The title carries the category and the region, and that is the whole job: the word "asimov" is a
 * science fiction writer before it is an app, so a title that leads with the name alone answers to
 * nothing anyone types. "Live odds" is what a reader says instead of "priced on a phone", and the
 * currency is the fact that separates this from a screen that only reads out news. The blog post at
 * /blog/prediction-markets-in-africa is where the argument for the phrase is made; this is where the
 * phrase has to appear.
 *
 * Pages do not override these. A per-page title used to diverge from the root one, so the tab said
 * one thing and the preview said another.
 */
const TITLE = "Prediction market app in Africa, live odds in USDC · Asimov";
const DESCRIPTION =
  "A price is a probability: 62 cents is 62%. Trade live prediction markets on Solana from a phone in Africa, settled in USDC from five dollars, with no account.";

export const metadata: Metadata = {
  // The site names itself once, as a template. A page says what it is about; the suffix says where
  // you are. Set as a plain string before, so every page that set its own title dropped the brand.
  title: { default: TITLE, template: "%s · Asimov" },
  description: DESCRIPTION,
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Asimov" },
  ...(site ? { metadataBase: new URL(site) } : {}),
  // The same site answers on the workers.dev host and on the custom domain. Without this, every
  // page is two URLs to a crawler and the citations split between them.
  ...(site ? { alternates: { canonical: site } } : {}),
  openGraph: {
    type: "website",
    siteName: "Asimov",
    title: TITLE,
    description: DESCRIPTION,
    ...(site ? { url: site } : {}),
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3ede1" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0a" },
  ],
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
    <html
      lang="en"
      className={`${display.variable} ${label.variable} ${mono.variable} antialiased`}
      // The boot script below writes data-theme before React hydrates, so the attribute the server
      // did not render is not a mismatch: it is the point.
      suppressHydrationWarning
    >
      <body className="bg-canvas font-sans text-ink">
        {/*
         * The printing, decided before the first paint.
         *
         * The palette is CSS, so an attribute on <html> is enough, but it has to land before the
         * page paints or a reader who chose light gets a black flash on every cold load. Nine
         * lines inline, ahead of everything else in the body, is cheaper than shipping a theme
         * library and it cannot fail to run: no import, no hydration.
         *
         * A `?theme=` wins over the stored choice for this load and is never written back.
         */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(){try{var q=new URLSearchParams(location.search).get("theme");' +
              'var s=q==="light"||q==="dark"?q:localStorage.getItem("asimov.theme");' +
              'if(s==="light"||s==="dark")document.documentElement.dataset.theme=s;}catch(e){}})();',
          }}
        />
        {/* What this site is, in the one form a crawler or an assistant can lift a sentence out of.
            The repo is in `sameAs` because it is the only profile we actually run: there is no
            company page to point at, and an invented one is worse than none. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                "@context": "https://schema.org",
                "@type": "Organization",
                name: "Asimov",
                ...(site ? { url: site } : {}),
                description:
                  "Live prediction markets on Solana, built for a phone in Africa. A price is a probability: 62 cents means the market thinks there is a 62% chance.",
                areaServed: "Africa",
                sameAs: ["https://github.com/IanoNjuguna/asimov"],
              },
              {
                "@context": "https://schema.org",
                "@type": "WebSite",
                name: "Asimov",
                ...(site ? { url: site } : {}),
              },
            ]),
          }}
        />
        {children}
        {beacon ? (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: beacon, spa: true })}
          />
        ) : null}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}

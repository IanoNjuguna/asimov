# A native build of Asimov: recon

Written 1 December 2026. Every number below was read off this repository or a package registry on
that date; every policy claim has its source. It is a measurement with a date, not a promise.

## The answer

**About 4 weeks to a phone that can place a real trade, 6 to 9 weeks to a shippable Android app. The
store is the gate, not the code, and for iOS the store is currently closed.**

The client port is ordinary work: 6 screens, 7 sheets, 6,800 lines of component code, and a `lib/` that
mostly copies across because it is plain TypeScript. The backend does not move at all: the 19 API routes
are stateless JSON, so a native app is a consumer of what already ships.

What decides the schedule is where the app can be listed:

- **Apple.** A developer of "Even", a mobile frontend on Polymarket's markets, reports a rejection under
  Guideline 5.3.4 because they had not provided licensing documentation for every country selected in
  App Store Connect, and had not limited availability to licensed locations
  ([Apple developer forums, thread 846498](https://developer.apple.com/forums/thread/846498), read
  1 December 2026). That is this app's exact shape. Kenya cannot produce that document, because our own
  [Kenya post](/blog/prediction-markets-in-kenya) records that the gambling regulator's prediction market
  licence category has not been published.
- **Google Play.** There is a Pilot Program for Prediction Market Apps: an application form plus the
  "Prediction Markets" option in the financial features declaration
  ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/16902027), read
  1 December 2026). Possible, gated on approval.
- **Solana dApp Store.** An APK signed with a release key, a 512 icon, a 1200x600 banner, 4 to 8
  screenshots, a public website, and terms and privacy pages on public HTTPS. Review takes 3 to 4
  business days ([submit a new app](https://docs.solanamobile.com/dapp-store/submit-new-app), read
  1 December 2026). No licensing questionnaire of the Apple kind, and Solana Mobile is one of the
  hackathon's sponsors.

So the honest shape of the project is: **an Android native app, listed on the Solana dApp Store, with
the web app unchanged as the iOS and SEO surface.** That is the 3-week end. Apple is a licensing
conversation this team cannot win yet, not an engineering task.

## What the code says

| Measurement | Value | Where |
| --- | --- | --- |
| Screens that are the product | 6: feed, market, portfolio, account, leaderboard, about | `app/(app)/*` |
| Overlay surfaces | 7 sheets: receive, send, search, notifications, welcome, tour, terms | `components/*Sheet.tsx` |
| Client components | 49 of 68 | `"use client"` count |
| Component code | 6,771 lines | `components/` |
| Route code | 2,789 lines | `app/` |
| Portable logic | 4,052 lines of source (`lib/` is 7,450 with tests) | `lib/` |
| Browser-only logic | 7 files touch `localStorage`, `window` or `navigator` | `lib/balance.ts`, `terms.ts`, `theme.ts`, `follow.ts`, `feed-filter.ts`, `positions.ts`, `trades.ts` |
| API routes | 19, all stateless JSON keyed on `ownerPubkey` in the body | `app/api/*` |
| Session state on the server | none: no `cookies()`, no `headers()` anywhere in `app/api` or `lib` | grep, 1 December 2026 |

That last row is the whole reason this is a port rather than a rewrite. A native client sends the same
`POST /api/order` with the same body, gets the same unsigned transaction back, signs it locally, and
`/api/submit` finishes the job. No cookie jar, no CORS, no auth token to invent.

## The client, layer by layer

| Layer | Today | Native | Days |
| --- | --- | --- | --- |
| Design system | CSS variables, two printings, `.label` and `.btn` utilities, four-layer shadows | one theme object plus `Text`, `Pressable`, `Sheet` primitives; shadows become two or three, not four | 3 to 4 |
| Navigation | next files under `(app)` with a `Dock` | `expo-router`, same tree, dock as a custom tab bar | included above |
| Feed | carousel, category filter, pager, search sheet, live deltas | `FlatList` + `react-native-reanimated`; the carousel's snap is native, and this layer gets better | 4 to 6 |
| Market | outcome rows, trade studio, live quote, rules block | the same, plus haptics on a side select | 6 to 9 |
| Chart | `lightweight-charts`, 518 lines | rebuild: multi-line SVG or victory-native; data already exists at `/api/history` + `/api/prices` | 2 to 4 of the above |
| Portfolio and wallet | balances, fills, receive/send, QR | CDP native login, `react-native-qrcode-svg`, share sheet | 4 to 6 |
| Account, leaderboard, about, sheets | as today | as today, no browser API in any of them | 3 to 4 |
| Wallet and signing | Wallet Standard on `window` | CDP native for the embedded wallet; Mobile Wallet Adapter for external Android wallets | 3 to 6 |
| Push, deep links, icons, listing | none | `expo-notifications`, `/m/[id]` as a deep link, dApp Store assets | 4 to 6 |
| Device QA | browser sizes | two printings, small phones, keyboard, safe areas | 4 to 6 |

Sum: 31 to 47 working days for everything, which is 6 to 9 weeks at one pair of hands. Phases 1 to 4,
the shortest path to a real trade on a phone, are 21 days: about 4 weeks.

These are working days of an engineer who already knows this code, not calendar weeks with a review
queue in them.

## Three decisions, with the evidence that settles them

**Wallet: both paths exist, and the split is by platform.**
`@coinbase/cdp-core@0.0.133` declares `@react-native-async-storage/async-storage`, `expo-secure-store`,
`expo-web-browser` and `x402-fetch` as peer dependencies, and its `dist/native` bundles carry
`signTransaction` and `signMessage`. The email OTP flow therefore ports, but
`@coinbase/cdp-hooks` is web only: it needs a thin native hook layer over the same SDK calls.
For a wallet the reader already has, `@solana-mobile/mobile-wallet-adapter-protocol@3.0.2` peers
`react-native >0.74`, and it is Android only, which is fine because the app is Android first. It needs
a dev client, not Expo Go.

**Chart: rebuild it, do not wrapper it.** A WebView holding `lightweight-charts` costs a day and gives
back a scrolling canvas inside a native screen, which is exactly the seam that stops an app feeling
native. The data is already served: `/api/history` for the series, `/api/prices` for the live tip at the
mid. victory-native 44 wants Skia, reanimated 4 and worklets; `react-native-wagmi-charts` 3 wants svg,
reanimated and gesture handler and is lighter. With four or five series and end labels, either works;
plain `react-native-svg` is also viable and has no gesture story to debug.

**Stack: Expo 58, expo-router 58.** Current versions read from the registry on 1 December 2026. Expo
buys EAS builds, which matters because this host has no iOS toolchain, and OTA updates for JS-only fixes.

## What native actually buys, so the effort goes where the feeling is

- **Sheets and dock.** A sheet that tracks the finger, rubber-bands at the bottom and dismisses on
  velocity is most of "native" in a feed app. That is one shared component, not 50 screens.
- **Haptics on the trade path**: side select, stake step, signature sent. Cheap, and it is the sound of
  the product being real.
- **Keyboard and safe areas** handled by the system, which the web app already fakes with
  `env(safe-area-inset-*)`.
- **Push** for a market that closes, which the PWA cannot do on iOS.
- **Mobile Wallet Adapter**: a native deep link into a phone wallet, which no browser tab matches.
- **Cold start and scroll** on a mid-range Android phone: `/markets` ships 259,689 bytes of HTML and
  then hydrates it (measured on the live host, 1 December 2026; the landing is 34,416). A native list
  renders from a JSON payload and no hydration pass.

## What it costs forever

Two implementations of one design, and they drift. The blog and the SEO layer stay web only, which is
correct: the app is where the trading happens, the site is where the finding happens. Every release now
has a review queue, a signing key and a version number.

## Phases, and the exit from each

1. **Skeleton, 3 days.** Expo app at `apps/mobile`, tokens and both printings, `Dock`, `Masthead`,
   `Sheet`, one screen rendering a hard-coded market. Exit: the two printings switch with the system.
2. **Feed, 5 days.** `/markets` against the real `/api` routes, carousel, filter, pager, search.
   Exit: a reader can browse every open market on a phone.
3. **Market and ticket, 8 days.** Outcome rows, ticket, live quote, chart, and a signing path stubbed
   behind a fake signer. Exit: the full ticket flow renders and refuses the same inputs the web app
   does.
4. **Wallet, 5 days.** CDP native login and signing, receive and send, QR, portfolio with fills.
   Exit: one real 5 USDC position bought and settled from the phone, read back from the chain.
5. **The rest of the surface, 4 days.** Account, leaderboard, about, welcome and tour sheets.
   Exit: no screen in the app is a stub.
6. **Native polish, 4 days.** Haptics, gestures, keyboard, safe areas, both printings, small phones.
7. **Distribution, 3 days.** Public `/terms` and `/privacy` pages (the copy already exists in
   `lib/terms.ts`, 26 lines, reaching it only through a sheet today), a signed release APK, the dApp
   Store listing assets, push wiring.

## What would change the estimate

- **dApp Store only, Android only**: drop iOS and the Apple question and the whole argument above
  stands, at 21 days to the first trade and 31 to 47 to a listed app.
- **Apple in scope**: the first task is a licensing answer, not a code one. Until the GRA publishes the
  category, the answer is no.
- **Chart as a WebView**: minus 2 to 4 days, and the app stops feeling native at the one screen a
  trader stares at.
- **Design drift**: if the native app is allowed a different look, phases 1 to 6 get cheaper and the
  product gets two personalities. Not recommended.

## Not ported, on purpose

The blog and the rest of the SEO surface (`app/blog/*`, `sitemap.ts`, `llms.txt`, structured data),
the service worker and offline shell, the install prompt, and every `metadata` export. A native app has
no crawlers to please, and the website keeps doing that job.

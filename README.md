# Asimov

[![Live](https://img.shields.io/badge/live-asimov.company-ff4d00?style=flat-square)](https://asimov.company)
[![Deploy](https://github.com/IanoNjuguna/asimov/actions/workflows/deploy.yml/badge.svg)](https://github.com/IanoNjuguna/asimov/actions/workflows/deploy.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-ede6d8?style=flat-square)](LICENSE)
[![PWA](https://img.shields.io/badge/installs%20to-a%20home%20screen-121110?style=flat-square)](https://asimov.company)

[![Next.js](https://img.shields.io/badge/Next.js-16.4.6-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![bun](https://img.shields.io/badge/bun-1.3.14-f9f1e1?style=flat-square&logo=bun&logoColor=black)](https://bun.sh)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![Solana](https://img.shields.io/badge/Solana-mainnet-9945FF?style=flat-square&logo=solana&logoColor=white)](https://solana.com)
[![Jupiter](https://img.shields.io/badge/Jupiter-Prediction%20API-2DC08E?style=flat-square)](https://api.jup.ag)

**Live: https://asimov.company**, installable from that URL on a phone. Every push to `main`
publishes it; the deploy badge above is that workflow. **Demo:**
[Asimov on YouTube](https://youtube.com/playlist?list=PLTUe8zkxywLg).

## What it is

**A mobile-first prediction market built for university students getting a first taste of trading.**
**Odds on today's headlines, settled in USDC.**

A price is a probability: 62¢ on a headline is a 62% chance that the thing
happens, and the app is built to make that legible on a phone rather than in a spreadsheet.

What is live: feed, market with spread and depth, trade, portfolio with P&L and claim, leaderboard.

Events come from Jupiter's Prediction Market API, which aggregates Polymarket markets onto Solana.
**There are no contracts in this repo**: your wallet signs, Jupiter's keepers fill, the venue
settles, and the app never holds a cent of anyone's money.

When the headline you want does not exist yet, `/create` makes one on Panta, with the fee quoted
before anything is signed. Markets made there live in their own catalogue at `/explore`, because
Jupiter only lists Polymarket.

The board ranks wallets by what they moved, or by what their open positions are worth after fees. Tap
one, then a fill, and the ticket opens on the same side with the same contracts at today's price:
copying a trader is your own signature, not a mirror.

Sign-in is one card with two doors: a wallet that already exists on your device, or an email that
creates an embedded Solana wallet for you. Both end in the same place, because the embedded one
registers on the Wallet Standard like Phantom does.

## Screens

<a href="https://asimov.company"><img src="docs/screenshots/landing.webp" alt="The landing: Trade headlines, with Install app and Browse" width="100%"></a>

**Trade headlines.** Two doors, one card: a wallet you already have, or an email that makes one.

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/feed.webp" alt="The feed, filtered by category" width="100%"><br><sub>Feed, in the venue's trending order</sub></td>
    <td width="33%"><img src="docs/screenshots/market.webp" alt="A market: price, spread, chart, and the two sides" width="100%"><br><sub>Market: spread, depth, payout before you sign</sub></td>
    <td width="33%"><img src="docs/screenshots/portfolio.webp" alt="The portfolio: cost, value, P&L and eleven open positions" width="100%"><br><sub>Portfolio: cost, value, P&L, and the way out</sub></td>
  </tr>
  <tr>
    <td width="33%"><img src="docs/screenshots/board.webp" alt="The board: wallets ranked by volume or profit" width="100%"><br><sub>Board, ranked by volume or by profit</sub></td>
    <td width="33%"><img src="docs/screenshots/copy-sheet.webp" alt="A wallet's fills, each with a Copy control" width="100%"><br><sub>A wallet's fills, and Copy at today's price</sub></td>
    <td width="33%"></td>
  </tr>
</table>

<img src="docs/screenshots/explore.webp" alt="Explore: the other catalogue, with New market" width="100%">

**Explore** is the second catalogue: markets created here on Panta, with `New market` in reach.

## Run it

```bash
bun install
cp .env.example .env.local      # nothing in here is required to read markets
bun run dev                     # http://localhost:3000
```

The landing is `/`. The product is `/markets`, and it needs no key to look at.

Everything else is optional except your patience with the keyless rate limit:

| Variable | Buys you | Without it |
| --- | --- | --- |
| `JUP_API_KEY` (`portal.jup.ag`) | instant reads, and every trading call | reads go keyless at **0.5 req/s**, serialised in `lib/jup.ts`; trading is refused |
| `ALCHEMY_API_KEY` | chain reads for balances, claims and receipts | the public endpoint, which rate-limits the moment a few phones open the portfolio |
| `SOLANA_RPC_URL` | any endpoint at all; outranks the Alchemy key | falls back to Alchemy, then the public node |
| `NEXT_PUBLIC_ALLOW_TRADING=true` | signing sells | buys and prices still work; the sell controls say why they are off |
| `NEXT_PUBLIC_CDP_PROJECT_ID` | email sign-in with an embedded wallet | the email door is hidden and no Coinbase request leaves the browser |
| `NEXT_PUBLIC_CDP_EMBEDDED_WALLET` | a kill switch, `false` only | the login is on whenever a project id is set |
| `SUPABASE_*` (server only) | the leaderboard table | the board derives its numbers from the chain, slower |
| `PANTA_API_KEY` | creating a market | the create form stays inert, and says so |

**One local trap worth knowing before you file a bug.** The email door probes the CDP API from the
browser first. If `http://localhost:<port>` is not on that project's origin allowlist at
portal.cdp.coinbase.com, the probe is refused, the door removes itself, and the only trace is one
`[cdp] unreachable from this origin` line in the console. Wallet sign-in is unaffected.

```bash
bun run dev --port 3001         # the port is not fixed; the allowlist entry is
bun run verify                  # test, typecheck, lint, build
```

## Trading

The wallet is Wallet Standard, no vendor SDK. `solana:signTransaction` signs the transaction Jupiter
builds, and the signed bytes go back to the server to be submitted.

```
POST /api/order    ownerPubkey, marketId, side, amountUsd  -> unsigned tx + execution context
wallet             solana:signTransaction                  -> signed tx
POST /api/execute  signedTransaction, context              -> keeper network
GET  /api/order-status?order=<orderPubkey>                 -> pending | filled | failed
```

Three things worth knowing before you touch this:

- **The deposit is real USDC on mainnet.** There is no devnet for this venue, because the underlying
  markets are Polymarket's. Signing is therefore gated behind `NEXT_PUBLIC_ALLOW_TRADING=true`, so a
  build can price an order and still refuse to sign it.
- **The API key never reaches the browser.** Every Jupiter call that needs it happens in a route
  handler under `app/api/`.
- **An order account is not a fill.** The signed transaction only opens the order; Jupiter's keepers
  match it afterwards, so the UI polls the order status and the position shows up later.

Claims are different: Jupiter returns no execution context for them, so they are landed through
`SOLANA_RPC_URL` via `POST /api/submit`.

## Exiting

```
POST /api/sell       positionPubkey, ownerPubkey          -> unsigned sell + execution context
POST /api/close-all  ownerPubkey, slippageBps             -> one unsigned sell per open position
```

Both build through `DELETE /prediction/v1/positions`, so a sell is landed by the same
`POST /api/execute` as a buy. Closing all signs one transaction per position and reports which ones
failed rather than stopping at the first.

## Creating a market, on Panta

Jupiter's API has no create route, so creation is Panta's, and it is the one flow here that spends
money before it produces anything.

```
POST /api/markets/quote     question, category, startTime  -> quote + fee, valid ~5 minutes
POST /api/markets/build     createId                       -> unsigned transaction
wallet                      solana:signTransaction         -> signed transaction
POST /api/markets/register  createId, signature            -> the market exists
```

What that costs and what it insists on:

- **5 USDC for a standard market**, quoted as 2 USDC of liquidity and 3 of platform fee. It is not
  refunded, so the form reads the fee out loud before anything is signed.
- **One pass, or re-quote.** The quote carries a session of about five minutes and a blockhash that
  lives 60 seconds, so the form is built to be finished in one go; anything that comes back stale
  re-quotes instead of signing an old one.
- **`startTime` must be more than an hour out.** Sending `now + 3600` is refused, because the round
  trip eats the difference; the route sends `now + 3720`.
- **A market made here is not in the feed.** Jupiter lists Polymarket, so a Panta market lives in
  Panta's catalogue, which is `/explore`. That is why the app has two catalogues rather than one.
- `PANTA_API_KEY` is server-side only. Without it the form stays inert, and says so instead of
  pretending.

## Copying a trade

The board ranks wallets by what they moved. Tap a row and you get that wallet's fills, in a sheet:
what they bought, on which side, in which market, and when.

Every fill carries **Copy**, which opens that market with the same side chosen and the same contracts
already in the ticket at today's price. Then you sign your own order. Nothing is mirrored, and the
wallet you copied never learns about it.

- The size is the same number of contracts at the current mark, clamped to the ticket's own limits
  (5 to 250 USDC). When the cap cuts it, the row says what it was cut from.
- A past fill cannot be replayed at its price. The copy is a new order at the price that exists now,
  which is the only price anyone can actually get.
- Copy is a deep link with intent, not a subscription. Watching a wallet and mirroring it as it
  trades needs a delegated signer, which is a smart-wallet permission and not a button, so it is not
  here and does not pretend to be.

## Shape

| Path | What it does |
| --- | --- |
| `app/page.tsx` | Landing: no upstream calls, the mark, `Install app`, `Browse` |
| `app/(app)/markets/page.tsx` | Feed, filterable by category, in the venue's trending order |
| `app/(app)/m/[id]/page.tsx` | Market: price, spread, depth, payout math, resolution rules |
| `app/(app)/explore/page.tsx` | The other catalogue, Panta's markets, with the create flow |
| `app/(app)/portfolio/page.tsx` | Positions, cost basis, P&L, wallet balance, receipts, claim |
| `app/(app)/leaderboard/page.tsx` | Wallets ranked by the size of the trades they moved |
| `app/(app)/account/page.tsx` | Identity, the wallet's address, custody and legal |
| `app/(app)/create/page.tsx` | Market creation, inert until a Panta key is configured |
| `app/(app)/layout.tsx` | The app shell: phone-width column, dock, CDP gate |
| `app/manifest.ts` | The web manifest, which is what makes the app installable |
| `app/api/*` | Key-holding proxy: order, execute, order status, positions, claim, submit, markets |
| `app/api/markets/*` | Panta: quote, build, register, and the list `/explore` reads |
| `lib/jup.ts` | Server-only API client: throttle, TTL cache, typed in micro USD |
| `lib/panta.ts` | Server-only Panta client: the create flow, behind `PANTA_API_KEY` |
| `lib/wallet.tsx` | Wallet Standard discovery, connect, sign |
| `lib/cdp-config.ts` | Whether the embedded wallet is configured, read in one place |
| `lib/format.ts` | Micro USD to cents, contracts, payouts, wallet amounts |
| `components/TradePanel.tsx` | Side, stake, review, sign, poll for the fill |
| `components/WalletFills.tsx` | One wallet's fills, and the Copy control that opens a prefilled ticket |

`/` is the landing page, outside the app shell so it can use the width of a laptop. The routes under
`app/(app)` keep their own paths: the group is parentheses, not a segment.

## Installing it

The app is a PWA everywhere, so there is one install door rather than one per device. `public/sw.js`
is the smallest service worker that allows it.

- The worker caches exactly one file, `public/offline.html`. It never caches app HTML or an API
  response, because a cached price is a wrong price with a timestamp on it.
- Chrome needs a worker with a fetch handler before it offers "Install app", which is the other
  reason the file exists. Bump `VERSION` in it to retire an old cache.
- iPhone has no install download. Safari's Share sheet, then Add to Home Screen.
- There is no APK and there will not be one: a per-device button would lie wherever the browser, not
  the device, decides what a tap can do.

## Type

Archivo for display and body, IBM Plex Sans Condensed for labels, IBM Plex Mono for figures. All
three are vendored in `app/fonts`, latin subset only, wired with `next/font/local`, so no font
request leaves the page.

## Deployed

A Cloudflare Worker named `asimov`, built with vinext. `main` deploys itself:
`.github/workflows/deploy.yml` runs `bunx cf build` and `bunx cf deploy --prebuilt --mode production`
on every push, and the same two commands run from a laptop.

A Worker goes cold between requests, so rendered pages are cached in Workers KV (`kvDataAdapter()` in
`vite.config.ts`). vinext refuses to publish revalidating routes without a persistent cache, which is
the check that stops a quiet deploy from halving the app's speed.

Two build-time facts that cost real time to find, so they live here: Vite replaces the whole of
`process.env` with `{}` in a module that mentions a `NEXT_PUBLIC_` key it was not given, so all five
keys are pinned to a literal in `vite.config.ts`; and `NEXT_PUBLIC_ALLOW_TRADING` gates sells, so a
deploy that forgets it ships a book nobody can close.

## Gates

```bash
bun run verify       # test, typecheck, lint, build
bun run icons:check  # fail if the PNG icons disagree with app/icon.svg
```

The app icon has one source, `app/icon.svg`. `bun run icons` regenerates `public/icons/icon-192.png`,
`icon-512.png`, `icon-512-maskable.png` and `app/apple-icon.png` from it. The maskable variant renders
the mark at 80% on a full-bleed field so Android's launcher can crop it to a circle without clipping
the glyph.

## Known limits

- The venue's API is beta. Screens read live data only, so an upstream failure says so instead of
  showing a stale list.
- Trading is blocked by the venue for United States and South Korea IP addresses. Deposits still work
  there; the app disables the action and prints the reason.
- The minimum order is 5 USDC and this app caps a single order at 250. Fees sit on top of the stake,
  so a 5 USDC order wants about 5.26 in the wallet.
- No custody and no own liquidity. The app never touches user funds, and every order asks the wallet
  to sign.
- Sell one position or all of them. There is no partial sell, and the API publishes no cancel, so
  abandoning a pending order means closing the position instead.
- A market created here is a Panta market and does not appear in the Jupiter feed: the two catalogues
  are separate, which is why `/explore` exists. Creating one costs 5 USDC and is not refunded, and the
  question is reviewed rather than published the instant you sign.
- Copy opens a ticket, it does not mirror. There is no standing follow and no auto-execution, because
  that needs a delegated signer rather than a tap.
- The board only knows the fills the venue's tape has served since this deploy started writing them,
  so a young board is a short one, and a wallet that has not traded since is not on it.
- Fills move JupUSD, not USDC, so a chain read keyed on USDC finds nothing in them.
- Email sign-in needs that origin on the CDP allowlist and a path to Coinbase. When either is missing
  the door hides itself rather than offering a button that fails.
- English only, one theme. There is no light mode because the reference is a printed poster on dark
  stock.

## License

MIT, copyright 2026 Ian Njuguna. See `LICENSE`.

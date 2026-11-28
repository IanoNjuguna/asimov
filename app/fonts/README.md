# Fonts

Two families, both served from this repository rather than fetched by
`next/font/google`. A build never needs a route to a font CDN, and the files that
ship are the files in this directory, reviewable in the diff.

- `poppins-{400,500,600,700}.woff2` — Poppins, static, latin subset. Headlines,
  body and labels (`--font-sans`, `--font-label`).
- `jetbrains-mono-var.woff2` — JetBrains Mono, VARIABLE (`wght` 400-800), latin
  subset. One file serves every weight. Prices, payouts, addresses
  (`--font-mono`). It is monospaced by design, which is why every figure in the
  app uses it: a probability that shifts width as it ticks is unreadable.
- `OFL-poppins.txt`, `OFL-jetbrainsmono.txt` — the licences both families ship
  under. The SIL Open Font License requires the licence to travel with the font.

Provenance: `fonts.googleapis.com/css2?family=...` with a Chrome user agent, the
`latin` block only (`unicode-range: U+0000-00FF`), downloaded once. To add a
weight, vendor the file and declare it in `app/layout.tsx`; do not reintroduce
`next/font/google`, which moves the fetch back into the build.

Shared with `seti-v4/web/app/fonts/`, which is where these came from. Same files,
same licences, so the two products are set in the same type.

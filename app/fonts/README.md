# Fonts

Three roles, three faces, all served from this repository rather than fetched by
`next/font/google`. A build never needs a route to a font CDN, and the files that ship
are the files in this directory, reviewable in the diff.

- `archivo-var.woff2` — Archivo, VARIABLE (`wght` 100-900), latin subset. The wordmark,
  headlines and body (`--font-display`). One file serves every weight.
- `plex-cond-{400,500,600}.woff2` — IBM Plex Sans Condensed, static, latin subset. The
  institutional labels, which is what `.label` is built on, so the landing's small caps and
  the feed's are the same letterform (`--font-label-plex`).
- `plex-mono-{400,500}.woff2` — IBM Plex Mono, static, latin subset. Every figure
  (`--font-mono-plex`). Monospaced by design: a probability that shifts width as it ticks
  is unreadable.
- `OFL-archivo.txt`, `OFL-ibmplexsanscondensed.txt`, `OFL-ibmplexmono.txt` — the licences.
  The SIL Open Font License requires the licence to travel with the font.

Provenance: `fonts.googleapis.com/css2?family=...` with a Chrome user agent, the `latin`
block only (`unicode-range: U+0000-00FF`), downloaded once. To add a weight, vendor the file
and declare it in `app/layout.tsx`; do not reintroduce `next/font/google`, which moves the
fetch back into the build.

Poppins and JetBrains Mono were vendored here during the landing work and never adopted:
the app kept Archivo and IBM Plex, so both files sat here unused and were removed rather
than left as weight nothing imports.

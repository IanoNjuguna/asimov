import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * The palette is a contract, and it has two printings. Every colour the app paints text with is
 * measured here against every surface it can land on, in both modes, so a future tweak to a hex
 * fails a test instead of shipping at 3.8:1.
 *
 * The thresholds are WCAG 2.2 AA: 4.5 for text, 3 for a graphical object. Where a token is used
 * for both, it is held to the text floor.
 *
 * This reads app/globals.css rather than importing a TS palette on purpose. The tokens are the
 * source of truth for the CSS, and a copy in TypeScript would be free to drift from them.
 */

const css = readFileSync(path.join(import.meta.dir, "..", "app", "globals.css"), "utf8");

/** The contents of the nth css rule whose selector is `selector`, braces balanced. */
function blockAfter(selector: string, from = 0): string {
  const start = css.indexOf(selector, from);
  if (start < 0) throw new Error(`no ${selector} in globals.css`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`unbalanced ${selector}`);
}

/** `--name: value;` pairs, comments stripped. */
function tokens(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const bare = source.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of bare.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    out[match[1]] = match[2].trim();
  }
  return out;
}

const lightMedia = css.indexOf("@media (prefers-color-scheme: light)");
if (lightMedia < 0) throw new Error("globals.css has no light printing");

const palettes = {
  dark: tokens(blockAfter(":root", 0)),
  light: tokens(blockAfter(":root", lightMedia)),
};

function channels(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text inks, held against the three surfaces they actually sit on, at the text floor. */
const INKS = ["ink", "muted", "dim", "signal", "no", "yes"] as const;
const SURFACES = ["canvas", "surface", "raised"] as const;

/** Text on a fill of its own. Each pair is a real pairing in the components, not a hypothetical. */
const ON_FILLS: { label: string; fg: string; bg: string; min: number }[] = [
  { label: "text on the CTA coral (btn-cta)", fg: "on-cta", bg: "cta", min: 4.5 },
  { label: "headline on the coral field (landing h1)", fg: "on-field", bg: "field", min: 4.5 },
  { label: "mark on the teal field (a graphic)", fg: "on-field", bg: "field-alt", min: 3 },
  { label: "plate text (bg-ink, text-canvas)", fg: "canvas", bg: "ink", min: 4.5 },
  { label: "paper text on the signal fill (dock, btn-signal)", fg: "canvas", bg: "signal-fill", min: 4.5 },
];

/**
 * Every pair cleared, in both printings, with no exceptions. The quiet tier used to be the one
 * hole: `dim` read 4.40 on surface and 4.06 on raised in the dark printing, which is where most of
 * the 9 to 11px labels in the app sit. Raising it to #898474 bought 5.04 and 4.65 without lifting
 * it past `muted`, so the hierarchy is intact.
 */

describe("the palette, both printings", () => {
  test("light and dark define the same token names", () => {
    const dark = Object.keys(palettes.dark).filter((k) => !k.startsWith("--font"));
    const light = Object.keys(palettes.light).filter((k) => !k.startsWith("--font"));
    expect(new Set(light)).toEqual(new Set(dark));
  });

  test("every colour mapped into Tailwind has a variable behind it", () => {
    const mapping = tokens(blockAfter("@theme inline"));
    const missing = Object.entries(mapping)
      .filter(([, value]) => /^var\(--[a-z0-9-]+\)$/.test(value))
      .map(([, value]) => value.slice(6, -1))
      .filter((name) => !(name in palettes.dark));
    expect({ mapped_but_undefined: missing }).toEqual({ mapped_but_undefined: [] });
  });

  test("the light palette is written twice, and the copies agree", () => {
    // Once for `auto` (the OS decides) and once for a reader who picked light. CSS cannot share a
    // block between a media query and a selector, so the two are held against each other here: a
    // token edited in one and not the other fails this test instead of shipping two lights.
    const auto = tokens(blockAfter(":root", lightMedia));
    const explicit = tokens(blockAfter(':root[data-theme="light"]'));
    expect(explicit["--ink"]).toBe(auto["--ink"]);
    expect(explicit).toEqual(auto);
  });

  test("both printings can be forced, and auto stays reachable", () => {
    // The switch has three states everywhere it is implemented: the media query for auto, and an
    // attribute for each explicit choice. A missing attribute rule would make one chip a no-op.
    for (const theme of ["light", "dark"]) {
      expect(css).toContain(`:root[data-theme="${theme}"]`);
    }
    expect(css).toContain(":root:not([data-theme])");
  });

  for (const printing of ["dark", "light"] as const) {
    const palette = palettes[printing];

    test(`${printing}: text inks clear AA on every surface`, () => {
      const failures: string[] = [];
      for (const ink of INKS) {
        for (const surface of SURFACES) {
          const ratio = contrast(palette[`--${ink}`], palette[`--${surface}`]);
          if (ratio < 4.5) failures.push(`${ink} on ${surface}: ${ratio.toFixed(2)}`);
        }
      }
      expect(failures).toEqual([]);
    });

    test(`${printing}: text on a fill clears its floor`, () => {
      const failures: string[] = [];
      for (const pair of ON_FILLS) {
        const ratio = contrast(palette[`--${pair.fg}`], palette[`--${pair.bg}`]);
        if (ratio < pair.min) failures.push(`${pair.label}: ${ratio.toFixed(2)} (needs ${pair.min})`);
      }
      expect(failures).toEqual([]);
    });

    test(`${printing}: the hairlines stay visible without shouting`, () => {
      // A separator is neither text nor content: it has to read as a line on the ground and on a
      // card, and it must stay under 2:1 or it starts competing with the type.
      for (const surface of SURFACES) {
        const ratio = contrast(palette["--line"], palette[`--${surface}`]);
        expect(ratio).toBeGreaterThan(1.2);
        expect(ratio).toBeLessThan(2.2);
      }
    });

    test(`${printing}: a bar reads against its own track`, () => {
      // Outcome rows draw an ink bar on a line-coloured track: a graphical pair, 3:1.
      expect(contrast(palette["--ink"], palette["--line"])).toBeGreaterThan(3);
      expect(contrast(palette["--dim"], palette["--line"])).toBeGreaterThan(3);
    });

    test(`${printing}: every chart ink carries its own label`, () => {
      // A series colour is drawn twice on the chart: as the line, and as the 11px name and number
      // at its end. The heavier of the two jobs is text, so the ramp is held to 4.5, not 3.
      const failures: string[] = [];
      for (const n of [1, 2, 3, 4]) {
        for (const surface of SURFACES) {
          const ratio = contrast(palette[`--chart-${n}`], palette[`--${surface}`]);
          if (ratio < 4.5) failures.push(`chart-${n} on ${surface}: ${ratio.toFixed(2)}`);
        }
      }
      expect(failures).toEqual([]);
    });

    test(`${printing}: the four chart inks are four different colours`, () => {
      // Two series that measure the same are two series the reader cannot tell apart, whatever
      // their hue names say. This is a coarse floor on distance, not a colour-vision simulation:
      // it catches a copy-paste, and the end labels carry the rest.
      const inks = [1, 2, 3, 4].map((n) => channels(palette[`--chart-${n}`]));
      const failures: string[] = [];
      for (let i = 0; i < inks.length; i += 1) {
        for (let j = i + 1; j < inks.length; j += 1) {
          const gap = Math.sqrt(
            inks[i].reduce((sum, c, k) => sum + (c - inks[j][k]) ** 2, 0),
          );
          if (gap < 40) failures.push(`chart-${i + 1} vs chart-${j + 1}: ${gap.toFixed(0)}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }
});

// Icons, generated from the one source of truth: app/icon.svg.
//
// Three PNGs for the manifest and one for iOS have to agree with that SVG, and nothing was making
// them agree: they were traced once by hand and would silently drift the first time anyone touched
// the mark. This is the thing that regenerates them.
//
//   bun run icons            write the files
//   bun run icons --check    fail if the files on disk disagree with the SVG (for CI)
//
// Maskable is not the same picture at the same size. Android crops the icon with the launcher's own
// shape, so key content has to sit inside a circle of 80% of the width. The artwork is rendered at
// 80% and centred on a full-bleed canvas, which is why that one looks smaller than the plain icon.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const SOURCE = "app/icon.svg";
const FIELD = "#0b0b0a";

/** Render the SVG, either at full bleed or shrunk onto a field for the maskable variant. */
async function render(svg: Buffer, size: number, artScale: number): Promise<Buffer> {
  // density lifts the raster the SVG is rasterised at, so 192px does not come from a 400px trace.
  const art = await sharp(svg, { density: 1200 })
    .resize(Math.round(size * artScale), Math.round(size * artScale), { fit: "contain" })
    .png()
    .toBuffer();

  if (artScale === 1) return art;

  return sharp({ create: { width: size, height: size, channels: 4, background: FIELD } })
    .composite([{ input: art, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const TARGETS = [
  { file: "public/icons/icon-192.png", size: 192, artScale: 1 },
  { file: "public/icons/icon-512.png", size: 512, artScale: 1 },
  { file: "public/icons/icon-512-maskable.png", size: 512, artScale: 0.8 },
  { file: "app/apple-icon.png", size: 180, artScale: 1 },
];

const check = process.argv.includes("--check");
const svg = await readFile(path.join(ROOT, SOURCE));
const drift: string[] = [];

for (const target of TARGETS) {
  const full = path.join(ROOT, target.file);
  const png = await render(svg, target.size, target.artScale);

  if (check) {
    const current = await readFile(full).catch(() => null);
    if (!current || !current.equals(png)) drift.push(target.file);
    continue;
  }

  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, png);
  console.log(`${target.file}  ${target.size}x${target.size}  ${(png.length / 1024).toFixed(1)} kB`);
}

if (check) {
  if (drift.length) {
    console.error(`Icons out of date with ${SOURCE}:`);
    for (const file of drift) console.error(`  ${file}`);
    console.error("Run: bun run icons");
    process.exit(1);
  }
  console.log(`Icons match ${SOURCE}.`);
}

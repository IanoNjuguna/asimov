// The chart's two pure pieces: how an outcome's name fits at the end of its line, and where
// those labels sit when two of them want the same place. Both run without a DOM.

/**
 * An outcome's name, short enough to print beside its line.
 *
 * Cutting a title at nine characters is fine for words and ruins a number: `56,000-58,000` and
 * `54,000-56,000` both come out as `5…-…`, so two different brackets on one plot read
 * identically. A bracket is a pair of endpoints, so it is written as one: `56-58K`, `<52K`.
 */
export function chartLabel(title: string, max = 12): string {
  const compact = title
    .trim()
    .replace(/^([<>]?\s*\$?\d{1,3}),000\s*[-\u2013]\s*(\$?\d{1,3}),000$/, "$1-$2K")
    .replace(/(\d{1,3}),000/g, "$1K");

  if (compact.length <= max) return compact;
  // Break at a space when there is one: half a word is still a word.
  const space = compact.lastIndexOf(" ", max - 1);
  return `${compact.slice(0, space > 4 ? space : max - 1).trimEnd()}\u2026`;
}

/**
 * Where each end label sits, given where its line ends.
 *
 * Labels are pushed apart only as far as they collide, then the whole stack is slid until it is
 * inside the pane. The old clamp pulled the lowest label back to the pane's bottom EDGE, so its
 * baseline landed past the plot and `overflow-hidden` cut the glyphs in half.
 *
 * `top` and `bottom` are the pane's safe band, already inset by half a line of type.
 */
export function layoutLabels(ys: number[], top: number, bottom: number, step = 12): number[] {
  const n = ys.length;
  if (n === 0) return [];

  // A pane too short for the normal step gives every label an equal share of it instead.
  const gap = n > 1 ? Math.min(step, Math.max(7, (bottom - top) / (n - 1))) : step;

  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < n; k += 1) {
    order[k].y = Math.max(order[k].y, order[k - 1].y + gap);
  }

  const over = order[n - 1].y - bottom;
  if (over > 0) for (const label of order) label.y -= over;

  const under = top - order[0].y;
  if (under > 0) for (const label of order) label.y += under;

  // Back into the caller's order: label i belongs to the series that was passed at index i.
  const out = new Array<number>(n);
  for (const label of order) out[label.i] = label.y;
  return out;
}

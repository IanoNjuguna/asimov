// One pure piece: how an outcome's name fits on a chart, without a DOM.
//
// This used to be a pair. The other half laid out end labels on the hand-drawn plot, pushing them
// apart when two lines finished in the same place; the plotting now belongs to a chart library,
// which puts the value on the price scale and the name in our legend, so there is nothing left for
// that half to do.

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

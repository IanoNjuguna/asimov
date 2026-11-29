import { describe, expect, test } from "bun:test";
import { parseAvatars } from "./avatar";

/**
 * PostgREST answers an array of rows or an error object, and a row is only usable if it carries
 * both halves. A half row would render a broken image, so it is dropped rather than repaired.
 */
describe("reading avatar rows", () => {
  test("keeps a row that carries an asset and an image", () => {
    const rows = parseAvatars([
      { asset: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", image_url: "https://x/y.png" },
    ]);

    expect(rows).toEqual([
      { asset: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", imageUrl: "https://x/y.png" },
    ]);
  });

  test("drops a row missing either field", () => {
    expect(parseAvatars([{ asset: "abc" }, { image_url: "https://x/y.png" }, {}])).toEqual([]);
  });

  test("an error object is not a list of rows", () => {
    expect(parseAvatars({ message: "no" })).toEqual([]);
    expect(parseAvatars(null)).toEqual([]);
  });
});

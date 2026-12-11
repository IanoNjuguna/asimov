import { describe, expect, test } from "bun:test";
import { bestPrice, levelsFrom, orderbookFrom } from "@/lib/poly/book";

describe("levelsFrom", () => {
  test("the venue's decimal strings become cents, best price first", () => {
    const levels = levelsFrom([
      { price: "0.41", size: "120" },
      { price: "0.45", size: "80" },
      { price: "0.44", size: "10.5" },
    ]);
    expect(levels.map(([p]) => p)).toEqual([45, 44, 41]);
    expect(levels[0][1]).toBe(80);
  });

  test("junk is dropped rather than drawn as a full-width bar against nothing", () => {
    const levels = levelsFrom([
      { price: "0.5", size: "0" },
      { price: "abc", size: "10" },
      { price: "0.3", size: "NaN" },
      { price: "0.2", size: "5" },
    ]);
    expect(levels).toEqual([[20, 5]]);
  });

  test("an absent side is an empty ladder, not a throw", () => {
    expect(levelsFrom(undefined)).toEqual([]);
    expect(levelsFrom([])).toEqual([]);
  });
});

describe("orderbookFrom", () => {
  test("each outcome's bids are that outcome's levels", () => {
    const book = orderbookFrom(
      { bids: [{ price: "0.52", size: "100" }], asks: [{ price: "0.55", size: "40" }] },
      { bids: [{ price: "0.47", size: "70" }] },
    );
    expect(book.yes).toEqual([[52, 100]]);
    expect(book.no).toEqual([[47, 70]]);
  });

  test("a market quoted on one side keeps the other side empty", () => {
    const book = orderbookFrom({ bids: [{ price: "0.52", size: "100" }] }, null);
    expect(book.yes).toHaveLength(1);
    expect(book.no).toEqual([]);
  });
});

describe("bestPrice", () => {
  test("no quotes is null, and a price is never invented as zero", () => {
    expect(bestPrice([])).toBeNull();
    expect(bestPrice([[37, 5]])).toBe(37);
  });
});

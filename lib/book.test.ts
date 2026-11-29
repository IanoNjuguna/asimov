import { describe, expect, test } from "bun:test";
import { topLevels, totalSize } from "@/lib/book";

describe("topLevels", () => {
  // The measured payload: four fills at 100c, two at 99c, and five rows to fill.
  test("fills at the same price become one row, with their sizes summed", () => {
    const raw: [number, number][] = [
      [100, 132],
      [100, 185.2],
      [100, 654.01],
      [99, 19.99],
      [99, 529],
      [98, 40],
    ];
    const top = topLevels(raw, 5);
    expect(top[0][0]).toBe(100);
    expect(top[0][1]).toBeCloseTo(971.21, 2);
    expect(top[1][0]).toBe(99);
    expect(top[1][1]).toBeCloseTo(548.99, 2);
  });

  test("five rows mean five distinct prices, not two", () => {
    const raw: [number, number][] = [
      [100, 1],
      [100, 2],
      [100, 3],
      [99, 4],
      [99, 5],
      [98, 6],
      [97, 7],
      [96, 8],
    ];
    const top = topLevels(raw, 5);
    expect(top.map(([price]) => price)).toEqual([100, 99, 98, 97, 96]);
    expect(new Set(top.map(([price]) => price)).size).toBe(5);
  });

  test("best price first, whatever order the payload used", () => {
    expect(topLevels([[96, 1], [100, 1], [98, 1]], 5).map(([p]) => p)).toEqual([100, 98, 96]);
  });

  test("a short book keeps every level it has and an empty one keeps none", () => {
    expect(topLevels([[100, 1]], 5)).toEqual([[100, 1]]);
    expect(topLevels([], 5)).toEqual([]);
  });

  test("junk is dropped rather than printed as NaN", () => {
    const raw = [[Number.NaN, 5], [100, Number.POSITIVE_INFINITY], [97, 2]] as [number, number][];
    expect(topLevels(raw, 5)).toEqual([[97, 2]]);
  });
});

describe("totalSize", () => {
  test("sums a side whether or not the fills were merged first", () => {
    const raw: [number, number][] = [
      [100, 132],
      [100, 185.2],
      [99, 19.99],
    ];
    expect(totalSize(raw)).toBeCloseTo(337.19, 2);
    expect(totalSize(topLevels(raw, 5))).toBeCloseTo(337.19, 2);
  });

  test("an empty side is zero", () => {
    expect(totalSize([])).toBe(0);
  });
});

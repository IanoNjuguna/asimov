import { describe, expect, test } from "bun:test";
import { chartLabel, layoutLabels } from "@/lib/chart";

describe("chartLabel", () => {
  // The defect: nine characters of a bracket is the same nine characters for every bracket.
  test("a bracket keeps both endpoints, not the leading digits", () => {
    expect(chartLabel("56,000-58,000")).toBe("56-58K");
    expect(chartLabel("54,000-56,000")).toBe("54-56K");
    expect(chartLabel("64,000-66,000")).toBe("64-66K");
    expect(chartLabel("57,000-58,000")).not.toBe(chartLabel("54,000-56,000"));
  });

  test("open-ended and single prices compact too", () => {
    expect(chartLabel("<52,000")).toBe("<52K");
    expect(chartLabel("above 60,000")).toBe("above 60K");
    expect(chartLabel("$60,000")).toBe("$60K");
  });

  test("an en dash is a range as much as a hyphen", () => {
    expect(chartLabel("56,000\u201358,000")).toBe("56-58K");
  });

  test("a word title is cut at the last space that fits", () => {
    expect(chartLabel("George Russell wins the race", 12)).toBe("George\u2026");
    expect(chartLabel("PSOE", 12)).toBe("PSOE");
  });

  test("a long single word is cut on its own", () => {
    expect(chartLabel("Extraordinarily", 8)).toBe("Extraor\u2026");
  });

  test("a number that is not a thousands group is left alone", () => {
    expect(chartLabel("35 cents")).toBe("35 cents");
  });
});

describe("layoutLabels", () => {
  test("labels that do not collide stay on their own line", () => {
    expect(layoutLabels([10, 40, 80], 0, 120, 12)).toEqual([10, 40, 80]);
  });

  test("a collision pushes only the labels below it down", () => {
    const out = layoutLabels([50, 52, 90], 0, 120, 12);
    expect(out[0]).toBe(50);
    expect(out[1]).toBe(62);
    expect(out[2]).toBe(90);
  });

  test("the stack never falls past the bottom of the pane", () => {
    // Three labels wanting the floor: the old clamp put the last one ON the edge and the glyphs
    // fell outside the plot.
    const out = layoutLabels([110, 112, 114], 0, 120, 12);
    expect(Math.max(...out)).toBeLessThanOrEqual(120);
    for (const y of out) expect(y).toBeGreaterThanOrEqual(0);
  });

  test("the stack never rises past the top either", () => {
    const out = layoutLabels([4, 6, 8, 10], 20, 120, 12);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...out)).toBeLessThanOrEqual(120);
  });

  test("a pane shorter than the step shares its height instead of overflowing", () => {
    const out = layoutLabels([0, 0, 0, 0], 0, 30, 12);
    expect(Math.min(...out)).toBe(0);
    expect(Math.max(...out)).toBe(30);
    expect(new Set(out).size).toBe(4);
  });

  test("positions come back in the caller's order, not the sorted one", () => {
    expect(layoutLabels([80, 10, 50], 0, 120, 12)).toEqual([80, 10, 50]);
  });

  test("no labels, no positions", () => {
    expect(layoutLabels([], 0, 100)).toEqual([]);
  });
});

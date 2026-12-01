import { describe, expect, test } from "bun:test";
import { chartLabel } from "@/lib/chart";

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

import { describe, expect, test } from "bun:test";
import { toBaseUnits } from "@/lib/send";

/**
 * The money arithmetic, away from the screen. Every case here is a string that could reach the
 * input: the point is that the answer is exact and that a refusal is a refusal rather than a
 * rounded transfer.
 */
describe("typed amount to base units", () => {
  test("six decimals, the stablecoins", () => {
    expect(toBaseUnits("5", 6)).toBe("5000000");
    expect(toBaseUnits("5.00", 6)).toBe("5000000");
    expect(toBaseUnits("0.1", 6)).toBe("100000");
    expect(toBaseUnits("0.000001", 6)).toBe("1");
    expect(toBaseUnits(".5", 6)).toBe("500000");
  });

  test("nine decimals, SOL", () => {
    expect(toBaseUnits("0.001", 9)).toBe("1000000");
    expect(toBaseUnits("1.000000001", 9)).toBe("1000000001");
  });

  test("more precision than the mint has is refused, never rounded", () => {
    expect(toBaseUnits("1.2345678", 6)).toBeNull();
    expect(toBaseUnits("0.0000000001", 9)).toBeNull();
  });

  test("thousands separators are read, not treated as text", () => {
    expect(toBaseUnits("1,000", 6)).toBe("1000000000");
  });

  test("anything that is not a number is null", () => {
    expect(toBaseUnits("", 6)).toBeNull();
    expect(toBaseUnits(".", 6)).toBeNull();
    expect(toBaseUnits("abc", 6)).toBeNull();
    expect(toBaseUnits("1.2.3", 6)).toBeNull();
    expect(toBaseUnits("-5", 6)).toBeNull();
  });

  test("a float would have been wrong here, which is why it is a string walk", () => {
    // parseFloat("0.07") * 1e6 === 70000.00000000001
    expect(toBaseUnits("0.07", 6)).toBe("70000");
    expect(String(Math.round(Number.parseFloat("0.07") * 1e6))).toBe("70000");
  });
});

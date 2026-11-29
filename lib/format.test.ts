import { describe, expect, test } from "bun:test";
import { solAmount, usdcAmount } from "./format";

describe("usdcAmount", () => {
  test("base units to the cent", () => {
    expect(usdcAmount("0")).toBe("0.00");
    expect(usdcAmount("10000")).toBe("0.01");
    expect(usdcAmount("1234567")).toBe("1.23");
  });

  test("thousands are grouped, because a wallet can hold more than a thousand", () => {
    expect(usdcAmount("1234567890")).toBe("1,234.57");
    expect(usdcAmount("1000000000000")).toBe("1,000,000.00");
  });

  test("a number is accepted too: the route can send either", () => {
    expect(usdcAmount(5_500_000)).toBe("5.50");
  });

  test("nonsense is zero rather than NaN on the screen", () => {
    expect(usdcAmount("not a number")).toBe("0.00");
  });
});

describe("solAmount", () => {
  test("fees are small, so four places", () => {
    expect(solAmount(0.0214)).toBe("0.0214");
  });

  test("trailing zeros are trimmed", () => {
    expect(solAmount(0.02)).toBe("0.02");
    expect(solAmount(0.1)).toBe("0.1");
  });

  test("nothing, and almost nothing, each say so", () => {
    expect(solAmount(0)).toBe("0");
    expect(solAmount(0.00001)).toBe("<0.0001");
  });
});

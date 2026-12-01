import { describe, expect, test } from "bun:test";
import { multiple, solAmount, usdcAmount, usdMicro } from "./format";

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

describe("multiple", () => {
  test("a price is also what a dollar becomes", () => {
    expect(multiple(360000)).toBe("2.8x");
    expect(multiple(500000)).toBe("2.0x");
    expect(multiple(100000)).toBe("10x");
  });

  test("a long shot keeps no decimals above ten, because 33.3x is noise", () => {
    expect(multiple(30000)).toBe("33x");
    expect(multiple(3000)).toBe("333x");
  });

  test("a near certain contract never prints less than 1x", () => {
    expect(multiple(990000)).toBe("1.0x");
    expect(multiple(1000000)).toBe("1.0x");
  });

  test("a price of zero is a dash, not infinity", () => {
    expect(multiple(0)).toBe("—");
  });
});

describe("a portfolio total, which is two micro figures added", () => {
  test("32 cents of cash plus a $1.08 position is $1.40", () => {
    // The bug this pins: the cash read is micro and so is the venue's value, but one half was
    // divided by 1e6 and the other was not, and the screen read $1,081,800.32.
    expect(usdMicro(320_000 + 1_080_000)).toBe("$1.40");
  });

  test("a million micro is one dollar, not a million", () => {
    expect(usdMicro(1_000_000)).toBe("$1.00");
    expect(usdMicro(0)).toBe("$0.00");
  });
});

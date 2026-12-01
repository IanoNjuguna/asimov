import { describe, expect, test } from "bun:test";
import { yesTokenFor } from "@/lib/history";

const pair = ["YES_TOKEN", "NO_TOKEN"];

describe("yesTokenFor", () => {
  test("a market alone in its condition takes the first token", () => {
    const markets = [{ marketId: "m1", conditionId: "0xaaa", clobTokenIds: pair }];
    expect(yesTokenFor(markets, "m1")).toBe("YES_TOKEN");
  });

  test("two markets sharing one condition take one token each, in order", () => {
    // The tennis case: Jupiter lists one Polymarket condition as two markets and gives both the
    // same pair. The second outcome is the second token, and reading the first for both is what
    // drew the same team twice.
    const markets = [
      { marketId: "m-0", conditionId: "0xaaa", clobTokenIds: pair },
      { marketId: "m-1", conditionId: "0xaaa", clobTokenIds: pair },
    ];
    expect(yesTokenFor(markets, "m-0")).toBe("YES_TOKEN");
    expect(yesTokenFor(markets, "m-1")).toBe("NO_TOKEN");
  });

  test("interleaved conditions are counted separately", () => {
    const markets = [
      { marketId: "a0", conditionId: "0xaaa", clobTokenIds: ["a-yes", "a-no"] },
      { marketId: "b0", conditionId: "0xbbb", clobTokenIds: ["b-yes", "b-no"] },
      { marketId: "a1", conditionId: "0xaaa", clobTokenIds: ["a-yes", "a-no"] },
    ];
    expect(yesTokenFor(markets, "a0")).toBe("a-yes");
    expect(yesTokenFor(markets, "a1")).toBe("a-no");
    expect(yesTokenFor(markets, "b0")).toBe("b-yes");
  });

  test("a market with no condition is its own group", () => {
    const markets = [
      { marketId: "x", clobTokenIds: ["x-yes", "x-no"] },
      { marketId: "y", clobTokenIds: ["y-yes", "y-no"] },
    ];
    expect(yesTokenFor(markets, "y")).toBe("y-yes");
  });

  test("tokens sent as a JSON string are read", () => {
    const markets = [{ marketId: "m", conditionId: "0xaaa", clobTokenIds: JSON.stringify(pair) }];
    expect(yesTokenFor(markets, "m")).toBe("YES_TOKEN");
  });

  test("a market that is not in the list, or carries no tokens, is null", () => {
    expect(yesTokenFor([{ marketId: "m", clobTokenIds: pair }], "other")).toBeNull();
    expect(yesTokenFor([{ marketId: "m", clobTokenIds: [] }], "m")).toBeNull();
  });
});

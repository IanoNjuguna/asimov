import { describe, expect, test } from "bun:test";
import type { JupPosition } from "@/lib/jup";
import { copyContext, copySize, profitFrom } from "@/lib/profit";

/** The shape the venue returns, trimmed to the fields these functions read. */
function pos(overrides: Partial<JupPosition> = {}): JupPosition {
  return {
    pubkey: "positionA",
    ownerPubkey: "walletA",
    marketId: "POLY-7052169-1",
    isYes: true,
    contractsMicro: "623720000",
    contractsDecimal: "623.72",
    totalCostUsd: "384676418",
    valueUsd: "430366800",
    payoutUsd: "0",
    pnlUsd: "45690382",
    pnlUsdPercent: 11.87,
    claimable: false,
    claimed: false,
    claimedUsd: "0",
    ...overrides,
  };
}

describe("profitFrom", () => {
  test("the ranked number is profit after fees, not before", () => {
    // Measured on a real position: pnl 45690382, after fees 30666876.
    expect(profitFrom([pos({ pnlUsdAfterFees: "30666876" })]).usdMicro).toBe("30666876");
  });

  test("a payload with no after-fees field falls back to the plain profit", () => {
    expect(profitFrom([pos({ pnlUsdAfterFees: null })]).usdMicro).toBe("45690382");
  });

  test("profit across positions is a sum, and losses subtract", () => {
    const wallet = [
      pos({ pubkey: "a", pnlUsdAfterFees: "30000000" }),
      pos({ pubkey: "b", pnlUsdAfterFees: "-12000000" }),
      pos({ pubkey: "c", pnlUsdAfterFees: "5000000" }),
    ];
    expect(profitFrom(wallet)).toEqual({ usdMicro: "23000000", open: 3, winners: 2 });
  });

  test("realized profit is not added on top, so one fill is never counted twice", () => {
    const still = pos({ pnlUsdAfterFees: "1000000", realizedPnlUsd: "9000000" });
    expect(profitFrom([still]).usdMicro).toBe("1000000");
  });

  test("no positions is zero, not null: the wallet answered", () => {
    expect(profitFrom([])).toEqual({ usdMicro: "0", open: 0, winners: 0 });
  });

  test("a junk profit field counts as zero instead of printing NaN", () => {
    expect(profitFrom([pos({ pnlUsdAfterFees: "abc" })]).usdMicro).toBe("0");
  });
});

describe("copySize", () => {
  test("the same contracts at the current mark, in dollars", () => {
    // 623.72 contracts at 0.69 dollars each.
    expect(copySize("623.72", "690000")).toBe(430.37);
  });

  test("a position the venue has not priced is no size, never a guess", () => {
    expect(copySize("623.72", null)).toBeNull();
    expect(copySize("623.72", "0")).toBeNull();
    expect(copySize(null, "690000")).toBeNull();
    expect(copySize("0", "690000")).toBeNull();
  });
});

describe("copyContext", () => {
  test("the event and the market name are both kept, because one sits inside the other", () => {
    const context = copyContext([
      pos({
        eventMetadata: { title: "Baylor vs. Houston" },
        marketMetadata: { title: "Houston" },
        markPriceUsd: "690000",
      }),
    ]);
    expect(context.get("POLY-7052169-1")).toEqual({
      eventTitle: "Baylor vs. Houston",
      marketTitle: "Houston",
      sizeUsd: 430.37,
    });
  });

  test("a payload with only the market title still names the row", () => {
    const context = copyContext([pos({ marketMetadata: { title: "Under" } })]);
    expect(context.get("POLY-7052169-1")?.eventTitle).toBeNull();
    expect(context.get("POLY-7052169-1")?.marketTitle).toBe("Under");
  });

  test("two positions on one market resolve to the larger one, which is what a copy means", () => {
    const context = copyContext([
      pos({ pubkey: "small", contractsDecimal: "10", markPriceUsd: "690000" }),
      pos({ pubkey: "big", contractsDecimal: "623.72", markPriceUsd: "690000" }),
    ]);
    expect(context.get("POLY-7052169-1")?.sizeUsd).toBe(430.37);
    expect(context.size).toBe(1);
  });
});

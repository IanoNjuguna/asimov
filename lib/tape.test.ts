import { describe, expect, test } from "bun:test";
import { parseFills, toTradeRow, uniqueFills } from "@/lib/tape";

/** One row as the venue sends it: `amountUsd` is micro USDC and `timestamp` is unix seconds. */
const fill = {
  id: "order-5167255",
  ownerPubkey: "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P",
  marketId: "POLY-6535897-1",
  side: "yes",
  action: "buy",
  amountUsd: "1950497849",
  timestamp: 1795926205,
  eventTitle: "Sharks vs. Avalanche",
};

describe("toTradeRow", () => {
  test("a buy takes the money out, so the delta is negative", () => {
    expect(toTradeRow(fill)?.usd_delta).toBe("-1950497849");
  });

  test("a sell brings the money back, so the delta carries no sign", () => {
    expect(toTradeRow({ ...fill, action: "sell" })?.usd_delta).toBe("1950497849");
  });

  test("the size is copied as digits, never through a float", () => {
    const huge = { ...fill, amountUsd: "9007199254740993" };
    expect(toTradeRow(huge)?.usd_delta).toBe("-9007199254740993");
  });

  test("the block time is the fill's own second, as a timestamp with a zone", () => {
    expect(toTradeRow(fill)?.block_time).toBe(new Date(1795926205 * 1000).toISOString());
  });

  test("the venue's order id is the key, because it is what the tape repeats", () => {
    expect(toTradeRow(fill)?.trade_id).toBe("order-5167255");
  });

  test("a fill with no wallet is dropped, not ranked as nobody", () => {
    expect(toTradeRow({ ...fill, ownerPubkey: undefined })).toBeNull();
  });

  test("a side that is neither yes nor no is dropped", () => {
    expect(toTradeRow({ ...fill, side: "maybe" })).toBeNull();
  });

  test("an action that is neither buy nor sell is dropped", () => {
    expect(toTradeRow({ ...fill, action: "mint" })).toBeNull();
  });

  test("a size that is not digits is dropped rather than read as zero", () => {
    expect(toTradeRow({ ...fill, amountUsd: "large" })).toBeNull();
    expect(toTradeRow({ ...fill, amountUsd: "-5" })).toBeNull();
  });

  test("a zero-size fill is dropped: the table refuses a delta of zero", () => {
    expect(toTradeRow({ ...fill, amountUsd: "0" })).toBeNull();
  });

  test("a timestamp that is not a number is dropped", () => {
    expect(toTradeRow({ ...fill, timestamp: "yesterday" })).toBeNull();
  });
});

describe("parseFills", () => {
  test("a payload that is not an array is an empty page, not a throw", () => {
    expect(parseFills({ data: [fill] })).toEqual([]);
    expect(parseFills(null)).toEqual([]);
  });

  test("good rows survive a page that also carries bad ones", () => {
    const parsed = parseFills([fill, { ...fill, ownerPubkey: null }, fill]);
    expect(parsed).toHaveLength(2);
  });
});

describe("uniqueFills", () => {
  test("a re-read of the same fill is dropped", () => {
    const rows = parseFills([fill, fill]);
    expect(uniqueFills(rows)).toHaveLength(1);
  });

  test("a split fill of one order keeps both halves, because the second has its own second", () => {
    const rows = parseFills([fill, { ...fill, timestamp: fill.timestamp + 4 }]);
    expect(uniqueFills(rows)).toHaveLength(2);
  });
});

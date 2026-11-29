import { describe, expect, test } from "bun:test";
import { findOption, marketOptions, splitRules, type MarketOption } from "@/lib/options";
import type { JupMarket } from "@/lib/jup";

const market = (over: Partial<JupMarket> = {}): JupMarket => ({
  marketId: "M1",
  eventId: "E1",
  title: "58,000-60,000",
  status: "open",
  result: null,
  closeTime: 0,
  rulesPrimary: "",
  pricing: {
    buyYesPriceUsd: 750_000,
    sellYesPriceUsd: 740_000,
    buyNoPriceUsd: 260_000,
    sellNoPriceUsd: 250_000,
  },
  ...over,
});

describe("marketOptions", () => {
  test("keeps the venue's order, so a row does not move out from under a tapping finger", () => {
    const options = marketOptions([
      market({ marketId: "a", pricing: { ...market().pricing, buyYesPriceUsd: 100_000 } }),
      market({ marketId: "b", pricing: { ...market().pricing, buyYesPriceUsd: 900_000 } }),
      market({ marketId: "c", pricing: { ...market().pricing, buyYesPriceUsd: 500_000 } }),
    ]);

    expect(options.map((o) => o.marketId)).toEqual(["a", "b", "c"]);
  });

  test("a price the venue did not send becomes 0, never NaN", () => {
    const broken = market({
      pricing: { buyYesPriceUsd: Number.NaN } as unknown as JupMarket["pricing"],
    });

    const [option] = marketOptions([broken]);

    expect(option.yes).toBe(0);
    expect(option.no).toBe(0);
    expect(Number.isNaN(option.sellYes)).toBe(false);
  });

  test("carries the four prices the ticket and the price line need", () => {
    const [option] = marketOptions([market()]);

    expect(option).toEqual({
      marketId: "M1",
      title: "58,000-60,000",
      status: "open",
      result: null,
      yes: 750_000,
      no: 260_000,
      sellYes: 740_000,
      sellNo: 250_000,
      rulesLead: "Rules are published on the underlying market.",
      hasMoreRules: false,
    });
  });

  test("ships the first rule paragraph, not all six", () => {
    const [option] = marketOptions([
      market({ rulesPrimary: "Yes above 60k.\n\nNo below 60k.\n\nSettles at noon." }),
    ]);

    expect(option.rulesLead).toBe("Yes above 60k.");
    expect(option.hasMoreRules).toBe(true);
  });

  test("missing rules do not make an option undefined", () => {
    const [option] = marketOptions([market({ rulesPrimary: undefined as unknown as string })]);

    expect(option.rulesLead).toBe("Rules are published on the underlying market.");
    expect(option.hasMoreRules).toBe(false);
  });
});

describe("findOption", () => {
  const options: MarketOption[] = marketOptions([
    market({ marketId: "a" }),
    market({ marketId: "b" }),
  ]);

  test("returns the selected outcome", () => {
    expect(findOption(options, "b")?.marketId).toBe("b");
  });

  test("falls back to the first outcome when the id no longer resolves", () => {
    expect(findOption(options, "gone")?.marketId).toBe("a");
  });
});

describe("splitRules", () => {
  test("the first paragraph is the lead and the rest is the disclosure", () => {
    const { lead, rest } = splitRules("Yes if it closes above.\n\nNo otherwise.\n\nSettles at noon.");

    expect(lead).toBe("Yes if it closes above.");
    expect(rest).toEqual(["No otherwise.", "Settles at noon."]);
  });

  test("empty rules fall back to the sentence the page already printed", () => {
    const { lead, rest } = splitRules("");

    expect(lead).toBe("Rules are published on the underlying market.");
    expect(rest).toEqual([]);
  });

  test("whitespace-only rules are the same as none", () => {
    expect(splitRules("   \n\n  ").lead).toBe("Rules are published on the underlying market.");
  });
});

import { describe, expect, test } from "bun:test";
import { POLY, POLY_PAGE, VENUE } from "@/lib/poly/config";

describe("the fee", () => {
  test("our rate sits under the venue's ceiling, and the ceiling is not our rate", () => {
    expect(POLY.builderFeeBps).toBeGreaterThan(0);
    expect(POLY.builderFeeBps).toBeLessThanOrEqual(POLY.builderFeeCeilingBps);
    expect(POLY.builderFeeCeilingBps).toBe(100);
  });

  test("50 bps is the number the owner chose, not a number that drifted", () => {
    // A change here is a commercial decision: it moves the price of every taker fill.
    expect(POLY.builderFeeBps).toBe(50);
  });
});

describe("the deployment", () => {
  test("an unset VENUE reads Jupiter, so a deploy that says nothing does not switch venue", () => {
    expect(VENUE).toBe("jup");
  });

  test("every host is https and on its own subdomain", () => {
    for (const host of [POLY.gamma, POLY.clob, POLY.data]) {
      expect(host.startsWith("https://")).toBe(true);
      expect(new URL(host).hostname.endsWith("polymarket.com")).toBe(true);
    }
    expect(new Set([POLY.gamma, POLY.clob, POLY.data]).size).toBe(3);
  });

  test("the chain is Polygon mainnet and the page size is the API's real maximum", () => {
    expect(POLY.chainId).toBe(137);
    expect(POLY_PAGE).toBe(100);
  });
});

import { describe, expect, test } from "bun:test";
import { conditionIdFrom, identityFrom, parseRouteId, tokenIdsFrom } from "@/lib/poly/ids";

const CONDITION = "0x" + "ab".repeat(32);

describe("parseRouteId", () => {
  test("the ids this app has already printed resolve", () => {
    expect(parseRouteId("POLY-6053357-0")).toEqual({ gammaId: "6053357", outcomeIndex: 0 });
    expect(parseRouteId("POLY-6053357-1")).toEqual({ gammaId: "6053357", outcomeIndex: 1 });
  });

  test("anything that is not that shape is null, not a nearby market", () => {
    for (const bad of ["POLY-6053357", "6053357-0", "poly-6053357-0", "POLY--1", "POLY-12-2", ""]) {
      expect(parseRouteId(bad)).toBeNull();
    }
  });
});

describe("tokenIdsFrom", () => {
  test("the JSON string the API actually sends is parsed, not indexed into", () => {
    const [yes, no] = tokenIdsFrom({ clobTokenIds: '["111","222"]' });
    expect(yes).toBe("111");
    expect(no).toBe("222");
  });

  test("an array is already the shape and is accepted", () => {
    expect(tokenIdsFrom({ clobTokenIds: ["111", "222"] })).toEqual(["111", "222"]);
  });

  test("one id, an empty pair, or unparseable JSON throws", () => {
    expect(() => tokenIdsFrom({ clobTokenIds: '["111"]' })).toThrow();
    expect(() => tokenIdsFrom({ clobTokenIds: '["",""]' })).toThrow();
    expect(() => tokenIdsFrom({ clobTokenIds: "111,222" })).toThrow();
    expect(() => tokenIdsFrom({})).toThrow();
  });
});

describe("conditionIdFrom", () => {
  test("a 32-byte hex id passes through", () => {
    expect(conditionIdFrom({ conditionId: CONDITION })).toBe(CONDITION);
  });

  test("a short or absent id throws, because an order cannot be addressed without it", () => {
    expect(() => conditionIdFrom({ conditionId: "0xabc" })).toThrow();
    expect(() => conditionIdFrom({})).toThrow();
  });
});

describe("identityFrom", () => {
  test("a complete row resolves to everything an order needs", () => {
    const identity = identityFrom({ id: "42", conditionId: CONDITION, clobTokenIds: '["1","2"]' });
    expect(identity).toEqual({ gammaId: "42", conditionId: CONDITION, tokenIds: ["1", "2"] });
  });

  test("an incomplete row is null, which is what a stale link should render", () => {
    expect(identityFrom({ id: "42", conditionId: "0xabc" })).toBeNull();
    expect(identityFrom({ conditionId: CONDITION })).toBeNull();
  });
});

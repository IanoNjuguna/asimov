import { describe, expect, test } from "bun:test";
import { bound, take, type Bucket } from "@/lib/rate-limit";

const at = (ms: number) => 1_700_000_000_000 + ms;

describe("take", () => {
  test("a fresh client gets its whole burst, then nothing", () => {
    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < 5; i += 1) {
      expect(take(buckets, "ip", 30, 5, at(0)).ok).toBe(true);
    }
    const denied = take(buckets, "ip", 30, 5, at(0));
    expect(denied.ok).toBe(false);
  });

  test("a denial says when to come back, and never says zero", () => {
    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < 5; i += 1) take(buckets, "ip", 30, 5, at(0));
    const denied = take(buckets, "ip", 30, 5, at(0));
    expect(denied.ok).toBe(false);
    if (!denied.ok) {
      // 30 a minute is one token every two seconds.
      expect(denied.retryAfter).toBe(2);
    }
  });

  test("tokens refill at the stated rate and stop at the burst", () => {
    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < 5; i += 1) take(buckets, "ip", 30, 5, at(0));
    expect(take(buckets, "ip", 30, 5, at(1_999)).ok).toBe(false);
    expect(take(buckets, "ip", 30, 5, at(2_000)).ok).toBe(true);
    // That one taste of the refill spent the token it was waiting for, so the bucket is empty
    // again rather than parked at the burst.
    expect(buckets.get("ip")!.tokens).toBeLessThan(1);
    // A minute of silence refills thirty, and the burst caps it at five.
    let allowed = 0;
    for (let i = 0; i < 10; i += 1) if (take(buckets, "ip", 30, 5, at(120_000)).ok) allowed += 1;
    expect(allowed).toBe(5);
  });

  test("one client's spending does not touch another's", () => {
    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < 5; i += 1) take(buckets, "a", 30, 5, at(0));
    expect(take(buckets, "a", 30, 5, at(0)).ok).toBe(false);
    expect(take(buckets, "b", 30, 5, at(0)).ok).toBe(true);
  });

  test("a clock that goes backwards does not mint tokens", () => {
    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < 5; i += 1) take(buckets, "ip", 30, 5, at(10_000));
    // Same refusal as if no time had passed, not a full refund.
    expect(take(buckets, "ip", 30, 5, at(0)).ok).toBe(false);
  });
});

describe("bound", () => {
  test("a flood of distinct addresses resets the map instead of growing it forever", () => {
    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < 10; i += 1) take(buckets, `ip-${i}`, 30, 5, at(0));
    bound(buckets, 5);
    expect(buckets.size).toBe(0);
  });

  test("a normal map is left alone", () => {
    const buckets = new Map<string, Bucket>();
    take(buckets, "ip", 30, 5, at(0));
    bound(buckets, 5);
    expect(buckets.size).toBe(1);
  });
});

import { describe, expect, test } from "bun:test";
import { createMemo, createScheduler, withDeadline } from "@/lib/upstream";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("createScheduler", () => {
  test("callers start in the order they claimed a slot", async () => {
    const scheduler = createScheduler({ gapMs: 0 });
    const order: string[] = [];
    const call = (name: string) => scheduler.run(async () => void order.push(name));

    await Promise.all([call("first"), call("second"), call("third")]);
    expect(order).toEqual(["first", "second", "third"]);
  });

  test("the gap is measured between call starts, not between call ends", async () => {
    const scheduler = createScheduler({ gapMs: 30 });
    const starts: number[] = [];
    const call = () =>
      scheduler.run(async () => {
        starts.push(Date.now());
        await sleep(20);
      });

    await Promise.all([call(), call(), call()]);

    expect(starts).toHaveLength(3);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(25);
    expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(25);
  });

  test("a slow call does not hold the next slot, because a slot is a start time", async () => {
    const scheduler = createScheduler({ gapMs: 20 });
    const events: string[] = [];

    const slow = scheduler.run(async () => {
      events.push("slow-start");
      await sleep(120);
      events.push("slow-end");
    });
    // Claimed after the gap has passed and while the slow call is still running. A queue would
    // hold this behind it; a reservation starts it on its own mark.
    await sleep(40);
    const quick = scheduler.run(async () => void events.push("quick"));

    await Promise.all([slow, quick]);
    expect(events).toEqual(["slow-start", "quick", "slow-end"]);
  });

  test("a call that fails fails only its own caller", async () => {
    const scheduler = createScheduler({ gapMs: 0 });

    const bad = scheduler.run(async () => {
      throw new Error("jupiter GET /events -> 429");
    });
    const good = scheduler.run(async () => "ok");

    const outcome = await Promise.allSettled([bad, good]);
    expect(outcome[0]).toMatchObject({ status: "rejected", reason: { message: "jupiter GET /events -> 429" } });
    expect(outcome[1]).toEqual({ status: "fulfilled", value: "ok" });
  });
});

describe("createMemo", () => {
  test("an entry younger than its ttl is served", () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    memo.write("market:1", 1_000, { price: 0.42 });
    expect(memo.read("market:1", 1_000)).toEqual({ price: 0.42 });
  });

  test("an expired entry is a miss, and it is dropped rather than kept", async () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    memo.write("order:1", 5, { status: "pending" });

    await sleep(20);

    expect(memo.read("order:1", 5)).toBeUndefined();
    expect(memo.size).toBe(0);
  });

  test("a zero ttl neither hits nor stores, which is what a poll wants", () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });

    memo.write("status:1", 0, "filled");
    expect(memo.size).toBe(0);

    memo.write("status:1", 5_000, "filled");
    expect(memo.read("status:1", 0)).toBeUndefined();
    expect(memo.size).toBe(1);
  });

  test("the ceiling holds, and the oldest writes are what goes", () => {
    const memo = createMemo({ limit: 4, maxAgeMs: 60_000 });
    for (let i = 0; i < 8; i += 1) memo.write(`market:${i}`, 10_000, i);

    expect(memo.size).toBeLessThanOrEqual(4);
    expect(memo.read("market:7", 10_000)).toBe(7);
    expect(memo.read("market:0", 10_000)).toBeUndefined();
  });

  test("a dead entry makes room before a live one is dropped", async () => {
    const memo = createMemo({ limit: 2, maxAgeMs: 10 });
    memo.write("dead", 5, "stale");
    await sleep(20);

    memo.write("live-1", 10_000, 1);
    memo.write("live-2", 10_000, 2);

    expect(memo.read("live-1", 10_000)).toBe(1);
    expect(memo.read("live-2", 10_000)).toBe(2);
  });
});

describe("createMemo load", () => {
  test("a key inside its ttl is not called for again", async () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    let calls = 0;
    const read = () =>
      memo.load("jup:/events", 1_000, async () => {
        calls += 1;
        return "page";
      });

    await read();
    await read();

    expect(calls).toBe(1);
  });

  test("two readers on a cold key make two calls, and both are answered", async () => {
    // Not deduped on purpose: sharing the in-flight promise is what let one request await another
    // request's I/O on the Worker, and that is what took the feed down. The scheduler spaces them.
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    let calls = 0;
    const read = () =>
      memo.load("jup:/markets/m1", 1_000, async () => {
        calls += 1;
        const mine = calls;
        await sleep(10);
        return mine;
      });

    const [first, second] = await Promise.all([read(), read()]);

    expect(calls).toBe(2);
    expect([first, second].sort()).toEqual([1, 2]);
    // The last answer written is the one the cache keeps.
    expect(memo.read("jup:/markets/m1", 1_000)).toBe(2);
  });

  test("a rejection is not remembered, so the next ask is a retry", async () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    let calls = 0;
    const read = () =>
      memo.load("jup:/orderbook/m1", 1_000, async () => {
        calls += 1;
        if (calls === 1) throw new Error("jupiter GET /orderbook/m1 -> 500 boom");
        return "levels";
      });

    await expect(read()).rejects.toThrow("jupiter GET /orderbook/m1 -> 500 boom");
    expect(memo.size).toBe(0);
    expect(await read()).toBe("levels");
    expect(calls).toBe(2);
  });

  test("a zero ttl always calls, and stores nothing", async () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    let calls = 0;
    const poll = () =>
      memo.load("jup:/orders/status/o1", 0, async () => {
        calls += 1;
        const mine = calls;
        await sleep(10);
        return mine;
      });

    const [first, second] = await Promise.all([poll(), poll()]);

    expect(calls).toBe(2);
    expect(first).toBe(1);
    expect(second).toBe(2);
    expect(memo.size).toBe(0);
  });
});

describe("withDeadline", () => {
  test("a call that answers in time keeps its value", async () => {
    expect(await withDeadline(50, async () => "value", "jupiter GET /x")).toBe("value");
  });

  test("a socket that never answers fails, and the message names the call", async () => {
    const hung = () => new Promise<never>(() => undefined);

    await expect(withDeadline(20, hung, "jupiter GET /events")).rejects.toThrow(
      "jupiter GET /events -> no answer in 20 ms",
    );
  });

  test("a real failure is passed through, not relabelled as a timeout", async () => {
    const refuses = async () => {
      throw new Error("jupiter GET /x -> 403 Forbidden");
    };

    await expect(withDeadline(50, refuses, "jupiter GET /x")).rejects.toThrow(
      "jupiter GET /x -> 403 Forbidden",
    );
  });

  test("a call that answered leaves no timer behind to abort it later", async () => {
    let signal: AbortSignal | null = null;

    await withDeadline(
      20,
      async (given) => {
        signal = given;
        return "early";
      },
      "jupiter GET /x",
    );
    await sleep(40);

    expect(signal).not.toBeNull();
    expect(signal!.aborted).toBe(false);
  });
});

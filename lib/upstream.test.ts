import { describe, expect, test } from "bun:test";
import { createMemo, createScheduler, withDeadline } from "@/lib/upstream";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("createScheduler", () => {
  test("one call runs at a time", async () => {
    const scheduler = createScheduler({ gapMs: 0 });
    let live = 0;
    let peak = 0;

    const call = () =>
      scheduler.run("read", async () => {
        live += 1;
        peak = Math.max(peak, live);
        await sleep(2);
        live -= 1;
      });

    await Promise.all([call(), call(), call(), call(), call()]);
    expect(peak).toBe(1);
  });

  test("reads keep the order they were asked in", async () => {
    const scheduler = createScheduler({ gapMs: 0 });
    const order: string[] = [];
    const read = (name: string) => scheduler.run("read", async () => void order.push(name));

    await Promise.all([read("first"), read("second"), read("third")]);
    expect(order).toEqual(["first", "second", "third"]);
  });

  test("a trade starts before the reads that have not started", async () => {
    const scheduler = createScheduler({ gapMs: 0 });
    const order: string[] = [];
    const hold = () => sleep(5);

    const inFlight = scheduler.run("read", async () => {
      order.push("read-1");
      await hold();
    });
    const queued = [
      scheduler.run("read", async () => void order.push("read-2")),
      scheduler.run("read", async () => void order.push("read-3")),
    ];
    // Asked for LAST, and expected to run after only the read already in flight.
    const trade = scheduler.run("write", async () => void order.push("trade"));

    await Promise.all([inFlight, trade, ...queued]);
    expect(order).toEqual(["read-1", "trade", "read-2", "read-3"]);
  });

  test("the gap is measured between call starts, not between call ends", async () => {
    const scheduler = createScheduler({ gapMs: 30 });
    const starts: number[] = [];
    const call = () =>
      scheduler.run("read", async () => {
        starts.push(Date.now());
        await sleep(20);
      });

    await Promise.all([call(), call(), call()]);

    expect(starts).toHaveLength(3);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(25);
    expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(25);
  });

  test("a call that fails fails only its own caller", async () => {
    const scheduler = createScheduler({ gapMs: 0 });

    const bad = scheduler.run("read", async () => {
      throw new Error("jupiter GET /events -> 429");
    });
    const good = scheduler.run("read", async () => "ok");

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
  test("a cold key makes one call, however many ask at once", async () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    let calls = 0;
    const read = () =>
      memo.load("jup:/markets/m1", 1_000, async () => {
        calls += 1;
        await sleep(10);
        return { price: 0.42 };
      });

    const answers = await Promise.all([read(), read(), read()]);

    expect(calls).toBe(1);
    expect(answers).toEqual([{ price: 0.42 }, { price: 0.42 }, { price: 0.42 }]);
    expect(memo.read("jup:/markets/m1", 1_000)).toEqual({ price: 0.42 });
  });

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

  test("waiters share the failure, and the next ask is a new attempt", async () => {
    const memo = createMemo({ limit: 10, maxAgeMs: 60_000 });
    let calls = 0;
    const read = () =>
      memo.load("jup:/orderbook/m1", 1_000, async () => {
        calls += 1;
        await sleep(5);
        if (calls === 1) throw new Error("jupiter GET /orderbook/m1 -> 500 boom");
        return "levels";
      });

    const outcome = await Promise.allSettled([read(), read()]);
    expect(calls).toBe(1);
    expect(outcome[0]).toMatchObject({ status: "rejected" });
    expect(outcome[1]).toMatchObject({ status: "rejected" });

    // The rejection is not remembered, which is the difference between a retry and a cache.
    expect(await read()).toBe("levels");
    expect(calls).toBe(2);
  });

  test("a zero ttl never joins a call in flight, and never stores one", async () => {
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

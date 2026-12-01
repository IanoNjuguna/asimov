import { describe, expect, test } from "bun:test";
import { shortfall, upstream } from "@/lib/api";

/** The body a route hands back, read once. */
async function body(res: Response): Promise<{ error: string }> {
  return (await res.json()) as { error: string };
}

describe("upstream", () => {
  test("a Jupiter 403 keeps Jupiter's own advice", async () => {
    const res = upstream(new Error("jupiter /positions/x/claim -> 403 Forbidden"));
    expect(res.status).toBe(403);
    expect((await body(res)).error).toContain("JUP_API_KEY");
  });

  test("an RPC 403 is not blamed on Jupiter, and names the key that fixes it", async () => {
    const res = upstream(new Error("rpc getTransactionsForAddress -> 403"));
    const { error } = await body(res);

    expect(res.status).toBe(403);
    expect(error).toContain("ALCHEMY_API_KEY");
    expect(error).not.toContain("JUP_API_KEY");
  });

  test("a 502 carries no advice, because no key would have prevented it", async () => {
    const res = upstream(new Error("rpc getBalance -> 502"));
    const { error } = await body(res);

    expect(res.status).toBe(502);
    expect(error).not.toContain("ALCHEMY_API_KEY");
    expect(error).not.toContain("JUP_API_KEY");
  });

  test("a failure that is not an Error still answers", async () => {
    const res = upstream("something odd");
    expect(res.status).toBe(502);
    expect((await body(res)).error).toBe("Upstream request failed.");
  });

  test("the message is capped so a huge upstream body cannot fill the response", async () => {
    const res = upstream(new Error(`jupiter /x -> 403 ${"a".repeat(5000)}`));
    expect((await body(res)).error.length).toBeLessThan(400);
  });

  /** The shape `lib/jup` throws: a headline, then the venue's JSON envelope. */
  const refusal = (code: string, said: string) =>
    new Error(`jupiter /orders -> 400 {"type":"invalid_request_error","message":"${said}","code":"${code}"}`);

  describe("what the wallet is short of", () => {
    test("neither number is enough: both are named in one sentence", () => {
      const said = shortfall({ usdHeld: 0, usdNeeded: 5, solHeld: 0 });
      expect(said).toContain("$0.00 in USDC and 0.0000 SOL");
      expect(said).toContain("add $5.00 USDC and 0.001 SOL");
    });

    test("dollars only: names the gap in dollars and leaves SOL alone", () => {
      expect(shortfall({ usdHeld: 2, usdNeeded: 5, solHeld: 1 })).toBe(
        "This wallet holds $2.00 in USDC and 1.0000 SOL. This order deposits $5.00. Add $3.00 USDC and try again.",
      );
    });

    test("SOL only: names the floor, because fees are not paid in USDC", () => {
      const said = shortfall({ usdHeld: 20, usdNeeded: 5, solHeld: 0.0002 });
      expect(said).toContain("0.0002 SOL");
      expect(said).toContain("Deposit at least 0.001 SOL");
      expect(said).toContain("network fee");
      // It states what the wallet holds, so USDC appears; what it must not do is ask for more.
      expect(said).not.toContain("Add $");
    });

    test("enough of both: no sentence, so the route keeps the venue's own", () => {
      expect(shortfall({ usdHeld: 20, usdNeeded: 5, solHeld: 0.01 })).toBeNull();
    });
  });

  test("short funds become a sentence the reader can act on, not a JSON blob", async () => {
    const res = upstream(refusal("INSUFFICIENT_FUNDS", "Insufficient funds"));
    const { error } = await body(res);

    expect(res.status).toBe(409);
    expect(error).toContain("does not hold enough USDC");
    expect(error).not.toContain("{");
    expect(error).not.toContain("request_id");
  });

  test("a simulation the venue could not run reads as money, not as a shrug", async () => {
    const res = upstream(refusal("simulation_failed_unknown", "Something went wrong. Please try again"));
    const { error } = await body(res);

    expect(res.status).toBe(409);
    expect(error).toContain("cannot cover the stake");
    expect(error).not.toContain("Something went wrong");
  });

  test("a transaction the venue would not take says what to do", async () => {
    const res = upstream(refusal("invalid_transaction", "Transaction could not be submitted."));
    expect(res.status).toBe(502);
    expect((await body(res)).error).toBe("The order did not submit. Try again.");
  });

  test("an order with no fills is a 404 and a sentence, not an upstream fault", async () => {
    const res = upstream(refusal("order_history_not_found", "No order history found"));
    expect(res.status).toBe(404);
    expect((await body(res)).error).toBe("No fills for this order yet.");
  });

  test("a code we do not know still loses the envelope and keeps the sentence inside it", async () => {
    const res = upstream(refusal("SOMETHING_NEW", "Odd thing happened"));
    const { error } = await body(res);

    expect(error).toContain("Odd thing happened");
    expect(error).not.toContain("{");
    expect(error).not.toContain("invalid_request_error");
  });
});

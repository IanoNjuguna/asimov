import { describe, expect, test } from "bun:test";
import { upstream } from "@/lib/api";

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
});

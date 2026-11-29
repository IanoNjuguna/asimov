// Pre-flight for a claim, before a wallet signs it.
//
// /api/claim builds the payout transaction and hands it to the wallet, so an already claimed
// position or a wrong owner costs a signature and a network fee to find out. The node will answer
// the same question for free.
//
// sigVerify is off and the blockhash is replaced because the bytes are not signed yet and may
// have been built a moment earlier. Everything else is the transaction exactly as it would land.
import { rpcCall } from "@/lib/rpc";

export type Simulation =
  | { verdict: "ok" }
  | { verdict: "refused"; reason: string }
  | { verdict: "unverified"; reason: string };

type Result = { value: { err?: unknown; logs?: string[] | null } | null };

const CONFIG = {
  encoding: "base64",
  sigVerify: false,
  replaceRecentBlockhash: true,
  commitment: "confirmed",
} as const;

/**
 * What the node thinks of these bytes.
 *
 * Never throws: a node that is slow, refuses the method, or is missing entirely means the claim is
 * unverified, and an unverified claim still proceeds. Blocking a real payout on a failed check
 * would be worse than the check never existing.
 */
export async function simulateTransaction(base64: string): Promise<Simulation> {
  let answer: Result;
  try {
    answer = await rpcCall<Result>("simulateTransaction", [base64, CONFIG]);
  } catch (e) {
    return { verdict: "unverified", reason: e instanceof Error ? e.message : "simulation failed" };
  }

  if (!answer.value) return { verdict: "unverified", reason: "the node returned no simulation" };
  if (!answer.value.err) return { verdict: "ok" };

  return { verdict: "refused", reason: explain(answer.value.err, answer.value.logs) };
}

/**
 * The failure in one line, preferring the program's own log lines because they name the reason
 * a person can act on ("AlreadyClaimed") where the error object is an array of indices.
 */
function explain(err: unknown, logs: string[] | null | undefined): string {
  const useful = (logs ?? []).filter(
    (line) => line.startsWith("Program log:") || line.includes("Error:") || line.includes("failed"),
  );
  if (useful.length) return useful.slice(-2).join(" · ").slice(0, 220);

  if (typeof err === "string") return err;
  if (typeof err === "object" && err !== null) {
    const json = JSON.stringify(err);
    return json.length > 220 ? `${json.slice(0, 220)}...` : json;
  }
  return "the node simulated this transaction and it fails";
}

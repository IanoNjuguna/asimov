// Server-only Solana JSON-RPC.
//
// Alchemy answers when a key is present: the public endpoint rate-limits the moment a few phones
// open the portfolio or a claim lands. SOLANA_RPC_URL still wins over it, so an endpoint can be
// overridden without touching the key, and unsetting the key is the rollback.
const PUBLIC = "https://api.mainnet-beta.solana.com";
const KEY = process.env.ALCHEMY_API_KEY;
const ALCHEMY = KEY ? `https://solana-mainnet.g.alchemy.com/v2/${KEY}` : null;

/** Where every call below goes. Exported so `bun run alchemy:check` reports the host it used. */
export const rpcEndpoint = process.env.SOLANA_RPC_URL || ALCHEMY || PUBLIC;

type RpcResult<T> = { result?: T; error?: { code?: number; message?: string } };

/**
 * A JSON-RPC error with its code, so a caller can tell "this node does not have that method"
 * (-32601) from a transport that broke. Alchemy adds methods a plain node will refuse.
 */
export class RpcError extends Error {
  constructor(
    message: string,
    readonly code: number | null,
    readonly method: string,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

/** One JSON-RPC call. Alchemy puts its errors in `error` even on a 200, so both are checked. */
export async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(rpcEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as RpcResult<T> | null;
  if (!res.ok || !body) throw new Error(`rpc ${method} -> ${res.status}`);
  if (body.error) {
    throw new RpcError(body.error.message ?? `rpc ${method} failed`, body.error.code ?? null, method);
  }
  if (body.result === undefined) throw new Error(`rpc ${method} returned nothing`);
  return body.result;
}

/**
 * Read a wallet's spendable balances for a set of mints, plus SOL for fees. One call per mint.
 *
 * A set rather than one mint, because the venue does not settle in the one you paid with: a
 * deposit leaves as USDC and a sale comes back as JUPUSD, so a read that asks for USDC alone
 * reports a wallet that is short by exactly what it was paid.
 */
export async function getBalances(
  owner: string,
  mints: readonly string[],
): Promise<{ amounts: Record<string, string>; sol: number }> {
  type Parsed = {
    value: {
      account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } };
    }[];
  };

  const [perMint, lamports] = await Promise.all([
    Promise.all(
      mints.map((mint) =>
        rpcCall<Parsed>("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed" }]),
      ),
    ),
    rpcCall<{ value: number }>("getBalance", [owner]),
  ]);

  const amounts: Record<string, string> = {};
  mints.forEach((mint, index) => {
    // A wallet can hold the same mint in more than one account; the balance is the sum.
    amounts[mint] = String(
      perMint[index].value.reduce(
        (sum, acc) => sum + Number(acc.account.data.parsed.info.tokenAmount.amount ?? 0),
        0,
      ),
    );
  });

  return { amounts, sol: (lamports.value ?? 0) / 1e9 };
}

/**
 * Lands a signed transaction through plain JSON-RPC. Claim transactions come back
 * without an execution context, so they cannot use Jupiter's /execute.
 */
export async function submitSignedTransaction(base64: string): Promise<string> {
  const res = await fetch(rpcEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "sendTransaction",
      params: [base64, { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed" }],
    }),
    cache: "no-store",
  });

  const body = (await res.json().catch(() => null)) as RpcResult<string> | null;
  if (!res.ok || !body) throw new Error(`rpc ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
  if (body.error) throw new Error(body.error.message ?? "RPC rejected the transaction.");
  if (!body.result) throw new Error("RPC returned no signature.");
  return body.result;
}

/** What the chain says about one signature. "pending" is honest: the node has not settled it. */
export type SignatureOutcome =
  | { state: "pending" }
  | { state: "confirmed" }
  | { state: "failed"; error: string };

type StatusEntry = { confirmationStatus?: string; err?: unknown } | null;

/**
 * One signature's fate.
 *
 * A signature is not a payout. `/api/submit` used to hand one back and let the screen call it
 * claimed, so a transaction that failed on chain looked exactly like a successful claim.
 *
 * "processed" does not count as confirmed: at that point the transaction can still be dropped.
 */
export async function getSignatureOutcome(signature: string): Promise<SignatureOutcome> {
  const { value } = await rpcCall<{ value: StatusEntry[] }>("getSignatureStatuses", [
    [signature],
    { searchTransactionHistory: true },
  ]);

  const status = value?.[0] ?? null;
  if (!status) return { state: "pending" };
  if (status.err) return { state: "failed", error: describeRpcError(status.err) };
  if (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized") {
    return { state: "confirmed" };
  }
  return { state: "pending" };
}

/** Asks until the node settles a signature or the deadline passes. The last answer is returned. */
export async function waitForSignature(
  signature: string,
  { timeoutMs = 12_000, intervalMs = 400 }: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<SignatureOutcome> {
  const deadline = Date.now() + timeoutMs;
  let outcome = await getSignatureOutcome(signature);

  while (outcome.state === "pending" && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    outcome = await getSignatureOutcome(signature);
  }

  return outcome;
}

/** Instruction errors arrive as objects. The screen needs a sentence. */
function describeRpcError(err: unknown): string {
  if (typeof err === "string") return err;
  if (typeof err === "object" && err !== null) {
    const json = JSON.stringify(err);
    return json.length > 160 ? `${json.slice(0, 160)}...` : json;
  }
  return "the node rejected it";
}

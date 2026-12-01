import {
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { rpcCall } from "@/lib/rpc";
import { JUPUSD_MINT, USDC_MINT } from "@/lib/jup";

/**
 * Sending money out of the wallet.
 *
 * Three assets, and they are not the same shape: SOL is a system transfer, the two stablecoins are
 * a token account transfer that needs somewhere to land. A receiver with no token account for that
 * mint has nowhere to receive it, so the sender opens one: idempotent, one instruction, and it costs
 * them the rent (measured 1,488,440 lamports for a 165-byte account, about eleven cents). That is
 * why the build reports whether it had to, instead of opening accounts silently.
 *
 * The transaction is built here and signed in the browser, the same as every other one in this app:
 * the server never holds a key.
 */

export const SEND_ASSETS = ["SOL", "USDC", "JUPUSD"] as const;
export type SendAsset = (typeof SEND_ASSETS)[number];

export const isSendAsset = (value: unknown): value is SendAsset =>
  typeof value === "string" && (SEND_ASSETS as readonly string[]).includes(value);

const DECIMALS: Record<SendAsset, number> = { SOL: 9, USDC: 6, JUPUSD: 6 };

const MINT: Record<Exclude<SendAsset, "SOL">, string> = {
  USDC: USDC_MINT,
  JUPUSD: JUPUSD_MINT,
};

/** Base fee for one signature, and the rent a fresh 165-byte token account holds. */
export const BASE_FEE_LAMPORTS = 5_000;
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 1_488_440;

export type BuiltSend = {
  transaction: string;
  /** True when the receiver had no token account and this transaction opens one. */
  opensAccount: boolean;
  /** What this costs the sender in SOL, above the amount: the fee, plus the rent if it opens one. */
  feeLamports: number;
};

async function tokenAccountExists(address: PublicKey): Promise<boolean> {
  const info = await rpcCall<{ value: unknown }>("getAccountInfo", [
    address.toBase58(),
    { encoding: "base64" },
  ]);
  return info.value !== null;
}

export async function buildSend(input: {
  owner: string;
  to: string;
  asset: SendAsset;
  /** Amount in base units: lamports for SOL, micro for the stablecoins. */
  amount: bigint;
}): Promise<BuiltSend> {
  const owner = new PublicKey(input.owner);
  const to = new PublicKey(input.to);
  if (owner.equals(to)) throw new Error("That is this wallet's own address.");

  let opensAccount = false;
  const instructions = [];

  if (input.asset === "SOL") {
    instructions.push(
      SystemProgram.transfer({ fromPubkey: owner, toPubkey: to, lamports: input.amount }),
    );
  } else {
    const mint = new PublicKey(MINT[input.asset]);
    const source = getAssociatedTokenAddressSync(mint, owner);
    const destination = getAssociatedTokenAddressSync(mint, to);

    // The sender opens the destination's account when it does not exist. Idempotent, so the same
    // instruction is harmless when someone else opened it a block earlier.
    opensAccount = !(await tokenAccountExists(destination));
    if (opensAccount) {
      instructions.push(
        createAssociatedTokenAccountIdempotentInstruction(owner, destination, to, mint),
      );
    }

    instructions.push(
      createTransferCheckedInstruction(
        source,
        mint,
        destination,
        owner,
        input.amount,
        DECIMALS[input.asset],
      ),
    );
  }

  const { value } = await rpcCall<{ value: { blockhash: string } }>("getLatestBlockhash", [
    { commitment: "confirmed" },
  ]);

  const message = new TransactionMessage({
    payerKey: owner,
    recentBlockhash: value.blockhash,
    instructions,
  }).compileToV0Message();

  const transaction = new VersionedTransaction(message);

  return {
    transaction: Buffer.from(transaction.serialize()).toString("base64"),
    opensAccount,
    feeLamports: BASE_FEE_LAMPORTS + (opensAccount ? TOKEN_ACCOUNT_RENT_LAMPORTS : 0),
  };
}

export const decimalsFor = (asset: SendAsset) => DECIMALS[asset];

/**
 * A typed decimal into base units, without floating point.
 *
 * `parseFloat("0.1") * 1e6` is 100000.00000000001, and rounding that is the class of bug that
 * sends an amount one lamport short. This walks the string instead: whole part, fraction padded to
 * the mint's decimals, refused if the fraction is longer than the mint can express.
 */
export function toBaseUnits(value: string, decimals: number): string | null {
  const clean = value.trim().replace(/,/g, "");
  if (clean === "" || clean === "." || !/^\d*(\.\d*)?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  if (frac.length > decimals) return null;
  const padded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const base = BigInt(whole || "0") * BigInt(10) ** BigInt(decimals);
  return (base + BigInt(padded || "0")).toString();
}

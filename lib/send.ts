import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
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
 *
 * The two token instructions are written out rather than imported from `@solana/spl-token`. That
 * package pulls in `spl-token-metadata` and `spl-token-group`, whose `@solana/codecs` dependency
 * exposes no root entry under the `workerd` condition, so the Workers build cannot resolve it at
 * all. These are frozen ABI: a discriminator, a u64, and a fixed account order, pinned byte for
 * byte in `lib/send.test.ts` against what the real library produced.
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

export const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

/** Base fee for one signature, and the rent a fresh 165-byte token account holds. */
export const BASE_FEE_LAMPORTS = 5_000;
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 1_488_440;

/** The associated token account for a wallet and a mint: a PDA, not a random address. */
export function ataFor(mint: PublicKey, owner: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()],
    ATA_PROGRAM,
  )[0];
}

/** SPL Token `TransferChecked` (discriminator 12): a u64 amount, then the mint's decimals. */
export function transferChecked(args: {
  source: PublicKey;
  mint: PublicKey;
  destination: PublicKey;
  owner: PublicKey;
  amount: bigint;
  decimals: number;
}): TransactionInstruction {
  const data = Buffer.alloc(10);
  data.writeUInt8(12, 0);
  data.writeBigUInt64LE(args.amount, 1);
  data.writeUInt8(args.decimals, 9);

  return new TransactionInstruction({
    programId: TOKEN_PROGRAM,
    keys: [
      { pubkey: args.source, isSigner: false, isWritable: true },
      { pubkey: args.mint, isSigner: false, isWritable: false },
      { pubkey: args.destination, isSigner: false, isWritable: true },
      { pubkey: args.owner, isSigner: true, isWritable: false },
    ],
    data,
  });
}

/**
 * Create the receiver's token account, or do nothing when it is already there.
 *
 * `CreateIdempotent` (discriminator 1) rather than `Create`: a second sender racing us to open the
 * same account should not make this transfer fail.
 */
export function createIdempotentAta(args: {
  payer: PublicKey;
  ata: PublicKey;
  owner: PublicKey;
  mint: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: args.payer, isSigner: true, isWritable: true },
      { pubkey: args.ata, isSigner: false, isWritable: true },
      { pubkey: args.owner, isSigner: false, isWritable: false },
      { pubkey: args.mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  });
}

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
  const instructions: TransactionInstruction[] = [];

  if (input.asset === "SOL") {
    instructions.push(
      SystemProgram.transfer({ fromPubkey: owner, toPubkey: to, lamports: input.amount }),
    );
  } else {
    const mint = new PublicKey(MINT[input.asset]);
    const source = ataFor(mint, owner);
    const destination = ataFor(mint, to);

    // The sender opens the destination's account when it does not exist yet.
    opensAccount = !(await tokenAccountExists(destination));
    if (opensAccount) {
      instructions.push(createIdempotentAta({ payer: owner, ata: destination, owner: to, mint }));
    }

    instructions.push(
      transferChecked({
        source,
        mint,
        destination,
        owner,
        amount: input.amount,
        decimals: DECIMALS[input.asset],
      }),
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

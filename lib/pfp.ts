// Server only: the one transaction that mints a profile picture.
//
// Two instructions in one message, so the payment and the NFT land together or not at all:
//   1. the reader pays 0.30 USDC of their own money to the app's USDC account
//   2. Metaplex Core creates an asset owned by the reader
//
// The reader never needs SOL. The app's paying key covers the ~0.003 SOL of rent and fees and
// is paid back by instruction 1; it is also the asset's update authority, which is what lets a
// rule (non-transferable, one per wallet) be attached later without asking the reader again.
//
// The transaction is built and signed here, signed once more by the wallet, then submitted. The
// reader's key never reaches this process; `solana:signTransaction` in the browser is the only
// place it is used.

import { Keypair, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { create, mplCore } from "@metaplex-foundation/mpl-core";
import {
  createNoopSigner,
  createSignerFromKeypair,
  generateSigner,
  publicKey,
  signerIdentity,
} from "@metaplex-foundation/umi";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { USDC_MINT } from "./jup";
import { rpcCall, rpcEndpoint, submitSignedTransaction } from "./rpc";

/** What a mint costs the reader, in USDC micro units. Rent is 0.003 SOL, so this is margin. */
export const PRICE_MICRO = 300_000;

/** The name written on chain. Rent is charged per byte, so it stays short. */
const ASSET_NAME = "asimov";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

export type BuiltMint = { transaction: string; asset: string };

/** The key that pays rent and fees. Absent means this build has no picture feature. */
function payingKey(): Keypair | null {
  const secret = process.env.AVATAR_PAYER_SECRET;
  if (!secret) return null;
  try {
    const bytes = base58.serialize(secret.trim());
    return Keypair.fromSecretKey(bytes);
  } catch {
    return null;
  }
}

export function treasuryAccount(): PublicKey | null {
  const address = process.env.AVATAR_TREASURY_ATA;
  if (!address) return null;
  try {
    return new PublicKey(address.trim());
  } catch {
    return null;
  }
}

/** True when this build can mint at all. The screen asks before it offers the button. */
export const mintsEnabled = (): boolean => payingKey() !== null && treasuryAccount() !== null;

type TokenAccounts = {
  value: { pubkey: string; account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[];
};

/**
 * The reader's USDC token account and what is in it.
 *
 * A wallet can hold one mint in several accounts, so the fullest one is the source: a transfer
 * instruction names an account, not an owner, and picking an empty one fails the whole mint.
 */
export async function usdcAccountFor(owner: string): Promise<{ address: string; amount: bigint }> {
  const accounts = await rpcCall<TokenAccounts>("getTokenAccountsByOwner", [
    owner,
    { mint: USDC_MINT },
    { encoding: "jsonParsed" },
  ]);

  let best: { address: string; amount: bigint } | null = null;
  for (const account of accounts.value) {
    const amount = BigInt(account.account.data.parsed.info.tokenAmount.amount ?? 0);
    if (!best || amount > best.amount) best = { address: account.pubkey, amount };
  }
  if (!best) throw new Error("This wallet holds no USDC, so there is nothing to pay with.");
  return best;
}

/**
 * The nine bytes of an SPL Token `Transfer`: discriminator 3, then the amount as a little-endian
 * u64. Written out rather than pulled from a helper so the one instruction this app builds is
 * readable here, and asserted in lib/pfp.test.ts.
 */
export function transferData(amountMicro: number): Uint8Array {
  const data = new Uint8Array(9);
  data[0] = 3;
  new DataView(data.buffer).setBigUint64(1, BigInt(amountMicro), true);
  return data;
}

/**
 * Builds and partially signs. Throws with a sentence the sheet can print, because every one of
 * these is something the reader can act on.
 */
export async function buildMint(wallet: string, metaUrl: string): Promise<BuiltMint> {
  const pay = payingKey();
  const treasury = treasuryAccount();
  if (!pay || !treasury) throw new Error("Profile pictures are not configured on this build.");

  const source = await usdcAccountFor(wallet);
  if (source.amount < BigInt(PRICE_MICRO)) {
    throw new Error(
      `A picture costs 0.30 USDC and this wallet holds ${(Number(source.amount) / 1e6).toFixed(2)}.`,
    );
  }

  const core = createUmi(rpcEndpoint).use(mplCore());
  const umi = core.use(
    signerIdentity(createSignerFromKeypair(core, { publicKey: publicKey(pay.publicKey.toBase58()), secretKey: pay.secretKey })),
  );

  const asset = generateSigner(umi);
  // The wallet signs as owner and authority, but this process never holds its key: a noop
  // signer marks the slot as required so the wallet fills it, and nothing here can fill it.
  const owner = createNoopSigner(publicKey(wallet));

  // SPL Token `Transfer`: the reader's account, the app's account, and the reader as owner.
  const data = transferData(PRICE_MICRO);

  const transfer = {
    instruction: {
      programId: publicKey(TOKEN_PROGRAM),
      keys: [
        { pubkey: publicKey(source.address), isSigner: false, isWritable: true },
        { pubkey: publicKey(treasury.toBase58()), isSigner: false, isWritable: true },
        { pubkey: publicKey(wallet), isSigner: true, isWritable: false },
      ],
      data,
    },
    signers: [],
    bytesCreatedOnChain: 0,
  };

  const { value } = await rpcCall<{ value: { blockhash: string } }>("getLatestBlockhash", [
    { commitment: "confirmed" },
  ]);
  const blockhash = value.blockhash;

  const signed = await create(umi, {
    asset,
    name: ASSET_NAME,
    uri: metaUrl,
    owner: owner.publicKey,
    authority: owner,
    payer: umi.identity,
  })
    .prepend(transfer as never)
    .setBlockhash(blockhash)
    .buildAndSign(umi);

  return {
    transaction: Buffer.from(umi.transactions.serialize(signed)).toString("base64"),
    asset: asset.publicKey.toString(),
  };
}

/**
 * Lands what the wallet handed back.
 *
 * A wallet that drops the app's signature leaves a transaction that cannot execute, which costs
 * the reader nothing because nothing moved. Saying so beats a node error nobody can read.
 */
export async function submitMint(signedTransaction: string): Promise<string> {
  let parsed: VersionedTransaction;
  try {
    parsed = VersionedTransaction.deserialize(Buffer.from(signedTransaction, "base64"));
  } catch {
    throw new Error("That is not a transaction.");
  }

  const complete = parsed.signatures.every((signature) => signature.some((byte) => byte !== 0));
  if (!complete) throw new Error("The wallet signed without keeping the app's signature. Try again.");

  return submitSignedTransaction(signedTransaction);
}

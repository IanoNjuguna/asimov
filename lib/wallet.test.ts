import { describe, expect, test } from "bun:test";
import { pickAccount, SOLANA_MAINNET, toBase64, type WalletAccount } from "@/lib/wallet";

const account = (address: string, chains: readonly string[]): WalletAccount => ({
  address,
  chains,
  features: ["solana:signTransaction"],
});

describe("pickAccount", () => {
  test("takes the mainnet account, not the first one offered", () => {
    const picked = pickAccount([
      account("devnetOne", ["solana:devnet"]),
      account("mainnetOne", [SOLANA_MAINNET]),
    ]);
    expect(picked?.address).toBe("mainnetOne");
  });

  test("returns null when no account lists mainnet, instead of a chain we cannot sign on", () => {
    expect(pickAccount([account("devnetOne", ["solana:devnet"])])).toBeNull();
  });

  test("returns null for an empty list", () => {
    expect(pickAccount([])).toBeNull();
  });
});

describe("toBase64", () => {
  test("encodes the empty transaction", () => {
    expect(toBase64(new Uint8Array())).toBe("");
  });

  test("a transaction past the argument-list cap still encodes", () => {
    // 200 KB is far beyond any real transaction and past the spread-into-fromCharCode limit.
    const bytes = new Uint8Array(200_000);
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = index % 256;

    const encoded = toBase64(bytes);

    expect(encoded).toHaveLength(Math.ceil(bytes.length / 3) * 4);
    const decoded = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    expect(decoded).toEqual(bytes);
  });
});

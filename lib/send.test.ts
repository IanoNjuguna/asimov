import { describe, expect, test } from "bun:test";
import { PublicKey } from "@solana/web3.js";
import { ataFor, createIdempotentAta, toBaseUnits, transferChecked } from "@/lib/send";

/**
 * The money arithmetic, away from the screen. Every case here is a string that could reach the
 * input: the point is that the answer is exact and that a refusal is a refusal rather than a
 * rounded transfer.
 */
describe("typed amount to base units", () => {
  test("six decimals, the stablecoins", () => {
    expect(toBaseUnits("5", 6)).toBe("5000000");
    expect(toBaseUnits("5.00", 6)).toBe("5000000");
    expect(toBaseUnits("0.1", 6)).toBe("100000");
    expect(toBaseUnits("0.000001", 6)).toBe("1");
    expect(toBaseUnits(".5", 6)).toBe("500000");
  });

  test("nine decimals, SOL", () => {
    expect(toBaseUnits("0.001", 9)).toBe("1000000");
    expect(toBaseUnits("1.000000001", 9)).toBe("1000000001");
  });

  test("more precision than the mint has is refused, never rounded", () => {
    expect(toBaseUnits("1.2345678", 6)).toBeNull();
    expect(toBaseUnits("0.0000000001", 9)).toBeNull();
  });

  test("thousands separators are read, not treated as text", () => {
    expect(toBaseUnits("1,000", 6)).toBe("1000000000");
  });

  test("anything that is not a number is null", () => {
    expect(toBaseUnits("", 6)).toBeNull();
    expect(toBaseUnits(".", 6)).toBeNull();
    expect(toBaseUnits("abc", 6)).toBeNull();
    expect(toBaseUnits("1.2.3", 6)).toBeNull();
    expect(toBaseUnits("-5", 6)).toBeNull();
  });

  test("a float would have been wrong here, which is why it is a string walk", () => {
    // parseFloat("0.07") * 1e6 === 70000.00000000001
    expect(toBaseUnits("0.07", 6)).toBe("70000");
    expect(String(Math.round(Number.parseFloat("0.07") * 1e6))).toBe("70000");
  });
});

/**
 * The two token instructions, pinned against the bytes `@solana/spl-token` produced before this
 * repo stopped depending on it (its `@solana/codecs` has no root export under the `workerd`
 * condition, so the Workers build could not resolve the package at all). These values came from
 * the real library for this exact pair of addresses and amount; if an edit changes them, the
 * transfer would send somewhere else or move a different number.
 */
describe("the token instructions, byte for byte", () => {
  const owner = new PublicKey("7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU");
  const to = new PublicKey("5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9");
  const usdc = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

  test("the associated token account is the PDA the library derives", () => {
    expect(ataFor(usdc, owner).toBase58()).toBe("C4PRXFV6Gf5mytVZb6RoeLsG8CjcFWzR2EJ3dvwPTUJH");
    expect(ataFor(usdc, to).toBase58()).toBe("FzbcyEZ9m8xjtergWgWDq7mfPoHEbboBF791B6cTpzbq");
  });

  test("transferChecked carries discriminator 12, the amount, then the decimals", () => {
    const ix = transferChecked({
      source: ataFor(usdc, owner),
      mint: usdc,
      destination: ataFor(usdc, to),
      owner,
      amount: BigInt(1234567),
      decimals: 6,
    });

    expect(Buffer.from(ix.data).toString("hex")).toBe("0c87d612000000000006");
    expect(ix.keys.map((k) => `${k.pubkey.toBase58()}:${k.isSigner}:${k.isWritable}`)).toEqual([
      "C4PRXFV6Gf5mytVZb6RoeLsG8CjcFWzR2EJ3dvwPTUJH:false:true",
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v:false:false",
      "FzbcyEZ9m8xjtergWgWDq7mfPoHEbboBF791B6cTpzbq:false:true",
      "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU:true:false",
    ]);
  });

  test("the account creation is the idempotent one, with the payer first", () => {
    const ix = createIdempotentAta({ payer: owner, ata: ataFor(usdc, to), owner: to, mint: usdc });

    expect(Buffer.from(ix.data).toString("hex")).toBe("01");
    expect(ix.keys.map((k) => k.pubkey.toBase58())).toEqual([
      "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
      "FzbcyEZ9m8xjtergWgWDq7mfPoHEbboBF791B6cTpzbq",
      "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9",
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "11111111111111111111111111111111",
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    ]);
    expect(ix.keys[0].isSigner).toBe(true);
    expect(ix.keys[0].isWritable).toBe(true);
  });
});

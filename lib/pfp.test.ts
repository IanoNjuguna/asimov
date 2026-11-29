import { describe, expect, test } from "bun:test";
import { PRICE_MICRO, mintsEnabled, transferData, treasuryAccount } from "./pfp";

/**
 * The payment instruction is the only one this app encodes by hand, and it is the one that
 * moves money. Both facts make it worth asserting byte for byte: a wrong endianness or an
 * offset that starts at the discriminator instead of after it sends the wrong amount.
 */
describe("the SPL transfer the mint carries", () => {
  test("is the discriminator, then the amount little-endian behind it", () => {
    const data = transferData(PRICE_MICRO);

    expect(data.length).toBe(9);
    expect(data[0]).toBe(3);
    // 300000 = 0x493E0, so the low byte is 0xe0 and the rest are zero.
    expect([...data.slice(1)]).toEqual([0xe0, 0x93, 0x04, 0, 0, 0, 0, 0]);
  });

  test("reads back as the price the app charges", () => {
    const data = transferData(PRICE_MICRO);
    const view = new DataView(data.buffer, data.byteOffset + 1, 8);
    expect(view.getBigUint64(0, true)).toBe(BigInt(PRICE_MICRO));
  });

  test("0.30 USDC is 300000 micro units", () => {
    expect(PRICE_MICRO / 1e6).toBe(0.3);
  });
});

/**
 * A build with no key and no treasury must say so rather than offering a button that cannot
 * work. Bun starts every test file with the ambient environment, so this asserts the shape of
 * the answer, not a particular deployment.
 */
describe("whether this build can mint", () => {
  test("answers a boolean", () => {
    expect(typeof mintsEnabled()).toBe("boolean");
  });

  test("a treasury that is not a public key reads as absent", () => {
    const before = process.env.AVATAR_TREASURY_ATA;
    process.env.AVATAR_TREASURY_ATA = "not-a-key";
    try {
      expect(treasuryAccount()).toBeNull();
    } finally {
      if (before === undefined) delete process.env.AVATAR_TREASURY_ATA;
      else process.env.AVATAR_TREASURY_ATA = before;
    }
  });
});

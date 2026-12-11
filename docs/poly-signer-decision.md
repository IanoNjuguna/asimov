# The signer decision

Layer 1 of the venue stack (#308). It exists because every layer above it assumes the app can sign
EIP-712 typed data on Polygon, and today it cannot: the embedded wallet is CDP **Solana**
(`components/CdpProvider.tsx` → `{ projectId, solana: { createOnLogin: true } }`), a Solana key
cannot produce a Polygon signature, and `package.json` carries no `viem`, no `ethers` and no
Polymarket client at all.

Three questions, three answers. Two are settled from the packages themselves; one needs ten
minutes on a deployed origin because it is a runtime question and nothing else can answer it.

| Question | Status | Answer |
| --- | --- | --- |
| Can the app sign EIP-712 on Polygon? | **Answered**, runtime check owed | Yes: CDP ships an EIP-1193 provider with `eth_signTypedData_v4` |
| Which signature type does the venue see? | **Decided** | Deposit Wallet (`3`), deployed by the venue's relayer |
| Build the order layer or buy it? | **Decided** | Buy `@polymarket/client` for everything except builder HMAC |

---

## 1. The app can sign EIP-712, and the config is `'eoa'` not `true`

Read out of `@coinbase/cdp-core@0.0.135`, not from a summary of it:

```
dist/native-types/eip1193/handlers/eoa/handleSignTypedData.d.ts
  /** Handle eth_signTypedData_v4 request.
   *  Signs EIP-712 typed data using the user's primary account. */

dist/native-types/eip1193/handlers/smart-account/handleSignTypedData.d.ts
  (the same handler for a smart-account wallet)
```

So there is no `signTypedData` gap to route around: the CDP wallet exposes a full **EIP-1193
provider**, and typed-data signing is one of its methods. The bridge into viem is therefore
`createWalletClient({ chain: polygon, transport: custom(provider) })`, and
`walletClient.signTypedData(...)` becomes `eth_signTypedData_v4` on that provider. No account
abstraction, no `@base-org/account`, no second vendor.

### The order is not a flat signature

Everything above is about the **key**, and it is still true: the primitive is `eth_signTypedData_v4`
and the CDP wallet has it. What it does not settle is the **composition** an order needs, which the
venue's own docs state plainly (read 2026-12-11):

> Deposit wallets verify signatures through ERC-1271 and expect Solady's ERC-7739 `TypedDataSign`
> wrapper: the order is bound to the wallet's own domain, nested under the exchange's domain. A
> plain order signature fails the wallet's `isValidSignature` check.

So a correct signature over a flat `Order` struct against the exchange domain is not the signature a
type-3 order carries. The domains involved:

```text
Outer (the exchange):
  name              "Polymarket CTF Exchange"
  version           "3" for Polymarket V2 markets, "2" for CTF markets
  chainId           137
  verifyingContract 0xe3333700cA9d93003F00f0f71f8515005F6c00Aa   (V2 markets)
                    0xE111180000d2663C0091e4f400237545B87B996B   (CTF markets)
```

Three things follow, and the third is the one that changes how layer 3 is described:

1. The primitive finding in this document stands. It was necessary, not sufficient.
2. The domain is chosen **per market**: version and verifying contract both. A constant in our code
   will be wrong for half the catalogue.
3. The wrapper is not a wiring detail. `@polymarket/client` builds it; hand-rolling ERC-7739 is where
   a client loses a week to a signature that verifies against nothing. So layer 3 is not "wire the
   provider to viem and call `signTypedData`": it is "wire the wallet to the SDK, and prove what the
   SDK produced recovers."


**A correction to the plan while we are here.** Task 6 says
`ethereum: { createOnLogin: true }`. The type is not a boolean:

```
createOnLogin: 'eoa'    → a plain EOA, the wallet this app wants
createOnLogin: 'smart'  → a smart account, which is what pulls @base-org/account
```

`'eoa'` is the choice. It keeps one wallet shape in `lib/wallet.tsx`, keeps `@base-org/account`
out of the tree, and still gets `eth_signTypedData_v4`.

**What is still owed, and it is a runtime question.** None of the above proves the SDK boots on a
Cloudflare Workers origin with the project's allowlist. Both failures are silent-ish: a
non-allowlisted origin answers preflight `204` with no CORS header and the SDK throws where no
boundary catches it. So this is the check, on the deployed preview, once, and it is the only part
of this document that is not evidence:

```js
// In the console of the deployed origin, signed in, with the EVM wallet created on login:
const provider = window.__cdpProvider;      // wherever the app exposes it after layer 3
const [address] = await provider.request({ method: 'eth_requestAccounts' });

const typed = { types: { Mail: [ { name: 'contents', type: 'string' } ] },
                primaryType: 'Mail', domain: { name: 'probe', version: '1' },
                message: { contents: 'hello' } };

const sig = await provider.request({
  method: 'eth_signTypedData_v4',
  params: [address, JSON.stringify({ ...typed, domain: { ...typed.domain, chainId: 137 } })],
});
await (await import('viem')).recoverTypedDataAddress({ ...typed, signature: sig, address });
// expect the recovered address to equal `address`
```

If that recovers, layer 3 is a wiring task: the wallet to `@polymarket/client`, which builds the
order's nested payload. If it throws on the origin, the fix is the allowlist,
not the vendor.

## 2. Signature type 3: a Deposit Wallet, not a raw EOA

Measured on 2026-12-11 with `@polymarket/client@0.22.0` and a throwaway signer: **one
`createSecureClient({ signer, apiKey })` call is all it takes for the Deposit Wallet to exist on
Polygon.** The account read back as `{ signerType: 'OWNER', walletType: 3 }`, and the derived address
carried 146 bytes of proxy code. The proxy is deployed by the venue's relayer, so it costs the user
nothing and needs no POL.

What that decides, concretely:

- `maker` in the order struct is the **Deposit Wallet**, `signer` is the EOA. `signatureType` is `3`.
- Approvals (`setupTradingApprovals`, `approveErc20`) are proxy calls, which is why they are gasless
  and why the app must not try to send them from the EOA directly.
- A raw EOA (`0`) would make deployment, gas and every approval the app's problem. Rejected.

**The one thing this leaves open**, and it is small: whether the proxy is deployed at
`createSecureClient` time or lazily on the first trade. Both are fine; only the first needs the
relayer credentials in the Worker, and that is what decides the next section.

## 3. Buy the order layer, hand-roll only the HMAC

`@polymarket/client@0.22.0` ships the whole surface the plan was about to rebuild:
`createSecureClient`, `placeLimitOrder`, `postOrder`, `cancelOrder`, `setupTradingApprovals`,
`redeemPositions`, `splitPosition`, `mergePositions`, `authorizeSessionKey`, `signerFrom(walletClient)`
for a browser wallet, and `remoteBuilderSigning({ url })` for a server-held builder secret.

So Tasks 7 and 10 stop hand-rolling EIP-712 credential derivation, the ClobAuth message and the
HMAC request signature. What is left to decide is the one import that does not fit this runtime:

- The **builder code** is a field inside the order struct. It needs no secret and no HMAC. Every
  order can carry it with nothing but the user's signature.
- The **builder secret** is only used by the relayer (`builderApiKey` lives on the `@polymarket/client/node`
  subpath, which reaches for node's `crypto`). And `cloudflare.config.ts` declares exactly one
  compatibility flag, `handle_cross_request_promise_resolution`: **there is no `nodejs_compat` in this
  Worker.**

Three ways to resolve that, in order of preference:

1. **No relayer in the Worker at all.** If the proxy is deployed on first trade, the app never needs
   the builder secret, never needs node compat, and the order path is user-signed end to end. Test it
   before building anything: it removes an entire credential from the deployment.
2. **Add `nodejs_compat`** to `compatibilityFlags`. workerd supports it and the flag is one line, but
   it widens what every module in the bundle may import, which is a decision rather than a detail.
3. **Implement the HMAC header with WebCrypto** (import an HMAC key, sign the prehash, base64url).
   That is ~30 lines and keeps the runtime surface as it is. The prehash is
   `timestamp + METHOD + path + body`, uppercase method, empty body on GET.

Do not guess between these: (1) is a ten-minute check in the same browser session as section 1.

---

## What this changes in the plan

- Task 6: `ethereum: { createOnLogin: 'eoa' }`, and the signing bridge is viem's `custom(provider)`
  transport rather than an assumption about CDP's hooks.
- Task 7: no hand-rolled credential derivation. Use the SDK's `createSecureClient`, and say in that
  PR which of the three HMAC resolutions this deployment uses.
- Task 10: the struct keeps `signatureType: 3`, `maker` = Deposit Wallet, `signer` = EOA, and the
  builder **code** travels in the order.
- Risk 2 in the plan shrinks: the vendor is no longer in question, only the origin allowlist.

## What would change the answers

- If `eth_signTypedData_v4` throws on the deployed origin after the allowlist is confirmed, the
  fallback is Privy, and layers 3 to 5 change. This is now a check, not a redesign.
- If the proxy is only deployed by the relayer, section 3 collapses to choice 2 or 3.
- If the venue stops accepting `signatureType: 3`, the order struct changes and nothing else does.

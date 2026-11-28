// Alchemy smoke check: proves the key, the host, and the exact transport the app uses.
//
//   bun run alchemy:check
//
// Reads ALCHEMY_API_KEY from .env (Bun loads .env on its own, Next does the same in the app).
// Never prints the key, only the host it resolved. Without a key this fails rather than quietly
// measuring the public endpoint, because a green check that tested the fallback is worse than a red.
import { USDC_MINT } from "../lib/jup";
import { rpcCall, rpcEndpoint } from "../lib/rpc";

const host = new URL(rpcEndpoint).host;

console.log(`endpoint   ${host}`);

if (!process.env.ALCHEMY_API_KEY) {
  console.error(
    [
      "",
      "No ALCHEMY_API_KEY, so this would have measured the public endpoint instead.",
      "Put it in .env beside this repo:",
      "",
      "  ALCHEMY_API_KEY=<your-key>",
      "",
      "A key is free at https://dashboard.alchemy.com/ .",
    ].join("\n"),
  );
  process.exit(1);
}

// Alchemy exposes getHealth; a host that answers version but not health is still a working key,
// so the two are reported separately instead of one failing the whole run.
const health = await rpcCall<string>("getHealth", []).catch((e: unknown) => `unavailable (${String(e)})`);
const version = await rpcCall<{ "solana-core": string }>("getVersion", []);
const balance = await rpcCall<{ value: number }>("getBalance", [USDC_MINT]);
const mint = await rpcCall<{
  value: { data: { parsed: { info: { decimals: number; supply: string } } } } | null;
}>("getAccountInfo", [USDC_MINT, { encoding: "jsonParsed" }]);

const info = mint.value?.data.parsed.info;

console.log(`health     ${health}`);
console.log(`version    solana-core ${version["solana-core"]}`);
console.log(`balance    ${balance.value} lamports on the USDC mint account`);

if (!info) {
  console.error("\ngetAccountInfo returned nothing for the USDC mint. The host answers, the data does not.");
  process.exit(1);
}

console.log(`usdc mint  ${info.decimals} decimals, supply ${info.supply}`);
console.log("\nAlchemy is answering Solana mainnet for this checkout.");

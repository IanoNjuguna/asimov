import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";

/**
 * `rpc-websockets` declares only `browser` and `node` export conditions, so the Worker build
 * (workerd, worker, module, production, import) matches none of them and resolution fails with
 * `"." is not exported under the conditions [...]`. It arrives through @solana/web3.js, which the
 * CDP wallet pulls into the server graph.
 *
 * A Worker has a global WebSocket, so the browser build is the correct one there: this points at
 * it by path, because a bare subpath import would go through the same exports map and fail the
 * same way.
 */
const rpcWebsocketsBrowser = fileURLToPath(
  new URL("./node_modules/rpc-websockets/dist/index.browser.mjs", import.meta.url),
);

export default defineConfig({
  resolve: {
    alias: { "rpc-websockets": rpcWebsocketsBrowser },
  },
  plugins: [
    // The app marks pages with revalidate, so vinext refuses to deploy without a
    // persistent cache backend: a Worker goes cold between requests and an
    // in-memory cache would silently stop caching. KV is the smallest durable
    // one, and its namespace is declared in cloudflare.config.ts.
    vinext({ cache: { data: kvDataAdapter() } }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});

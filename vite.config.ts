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

/**
 * Every `NEXT_PUBLIC_` variable this app reads, pinned to a literal at build time.
 *
 * Left alone, Vite replaces `process.env` with `{}` in any module that mentions it, so a
 * variable missing from the build's environment compiles to `{}.NEXT_PUBLIC_X`: `undefined`,
 * silently, with nothing failing and nothing logged. That shipped once as a sign-in card with
 * no email door. Declaring each key here turns "absent" into an empty string instead, so the
 * behaviour is the written one and a grep of the built bundle means what it looks like.
 *
 * Add a key here when you add a `NEXT_PUBLIC_` read; `process.env` at build time is the
 * whole source of truth, so `.env.local` and CI's job env both work unchanged.
 */
const fromEnv = (key: string) => JSON.stringify(process.env[key] ?? "");

export default defineConfig({
  define: {
    "process.env.NEXT_PUBLIC_ALLOW_TRADING": fromEnv("NEXT_PUBLIC_ALLOW_TRADING"),
    "process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET": fromEnv("NEXT_PUBLIC_CDP_EMBEDDED_WALLET"),
    "process.env.NEXT_PUBLIC_CDP_PROJECT_ID": fromEnv("NEXT_PUBLIC_CDP_PROJECT_ID"),
    "process.env.NEXT_PUBLIC_IMAGE_RESIZE": fromEnv("NEXT_PUBLIC_IMAGE_RESIZE"),
    "process.env.NEXT_PUBLIC_SITE_URL": fromEnv("NEXT_PUBLIC_SITE_URL"),
    // The analytics beacon. Missing from this map, it compiled to `{}.NEXT_PUBLIC_CF_BEACON` in the
    // Worker build while reading fine under `next build`, which is why the tag was absent in
    // production and present locally for four deploys running.
    "process.env.NEXT_PUBLIC_CF_BEACON": fromEnv("NEXT_PUBLIC_CF_BEACON"),
  },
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

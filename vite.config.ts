import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";

export default defineConfig({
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

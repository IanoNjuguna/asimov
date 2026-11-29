import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "asimov",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-29",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Backs the KV data adapter declared on vinext() in vite.config.ts.
      // Namespace asimov-vinext-cache, id cc9298de29d445d9b4d87407139b1aea.
      VINEXT_KV_CACHE: bindings.kv(),
    },
  }),
});

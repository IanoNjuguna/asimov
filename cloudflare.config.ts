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
      // Pinned: cf provisions a namespace on first deploy, then tries to create
      // it again on the next one and fails with "title already exists" (10014).
      VINEXT_KV_CACHE: bindings.kv({ id: "afe58ff2a169476fbc98f7aa6b417c03" }),
    },
  }),
});

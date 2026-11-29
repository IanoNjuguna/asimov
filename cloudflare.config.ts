import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "asimov",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-29",
    // The Worker has issues, logs and traces on in the dashboard, and an upload ignores this file
    // only when the two agree. Omitting the block made `cf deploy` read the Worker as
    // logs:false, traces:false, issues:absent, abort the upload and say so: "Aborting the upload
    // operation because of conflicts. Rerun with `cf deploy --force` to override". Every push to
    // main failed at that line. Declared here, the dashboard state becomes the repo's state;
    // taking the `--force` route instead would have switched logging off on every deploy.
    observability: {
      enabled: true,
      issues: { enabled: true },
      logs: { enabled: true },
      traces: { enabled: true },
    },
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

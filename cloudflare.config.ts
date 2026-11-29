import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "asimov",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-29",
    // `lib/upstream.ts` keeps two module-scope structures that outlive a request: a memo of
    // in-flight promises and a queue that resolves them one call at a time. An isolate is reused
    // between requests, so request B can await a promise request A created, and workerd refuses
    // that by default: /api/positions answered 502 with "This promise was created by a request
    // that has since ended". This flag is the runtime's answer for exactly that pattern. The
    // principled fix is per-request state, which is a larger change than this one.
    compatibilityFlags: ["handle_cross_request_promise_resolution"],
    // The Worker in the account was created by wrangler.jsonc with `observability: { enabled: true }`,
    // so it logs, traces and files issues. Declaring the same here is not cosmetic: with these keys
    // absent `cf` generates the defaults (false) and aborts the upload as a remote/local conflict, in
    // a non-interactive run, on every push.
    observability: {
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

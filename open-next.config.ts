import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// The adapter's own config, not the app's. Deliberately empty: there is no R2 or KV binding in
// wrangler.jsonc, so there is no incremental cache to wire up. Adding one later is a binding and
// an `incrementalCache` line here, not a rewrite.
export default defineCloudflareConfig({});

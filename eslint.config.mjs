import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The Worker bundle: compiled output, thousands of generated files, not app source.
    ".open-next/**",
    // Vendored project skills: markdown plus throwaway reference code, not app source.
    ".agents/**",
    // Build output. Generated bundles fail rules that only make sense in source:
    // minified code trips rules-of-hooks on anything shaped like a hook call.
    ".cloudflare/**",
    "dist/**",
    ".vinext/**",
  ]),
]);

export default eslintConfig;

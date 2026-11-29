/**
 * The embedded wallet's configuration, read in one place.
 *
 * Two modules used to ask "is CDP on?" with the same expression, and a build whose
 * environment did not carry `NEXT_PUBLIC_CDP_EMBEDDED_WALLET` compiled it to
 * `{}.NEXT_PUBLIC_CDP_EMBEDDED_WALLET === "true"`, because Vite replaces the whole of
 * `process.env` with `{}` when the key is not defined. That is `undefined === "true"`,
 * so the deployed app silently turned the email door off and nothing logged a reason.
 *
 * So the project id is the configuration: no id, nothing to talk to. The flag is a kill
 * switch, and only an explicit `false` turns the feature off. A missing variable now
 * means "configured", not "off", which is the failure that actually happened.
 */
export const CDP_PROJECT_ID = process.env.NEXT_PUBLIC_CDP_PROJECT_ID ?? "";

export const CDP_ENABLED =
  Boolean(CDP_PROJECT_ID) && process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET !== "false";

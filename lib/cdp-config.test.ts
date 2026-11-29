import { describe, expect, test } from "bun:test";

/**
 * The gate is read once at module scope, so each case imports a fresh copy behind a query
 * string and restores the environment afterwards. What is asserted is the rule, not the
 * numbers: a deploy that loses the flag must still ship the email door, and only an
 * explicit "false" may turn it off.
 */
async function load(env: { projectId?: string; flag?: string }) {
  const before = {
    id: process.env.NEXT_PUBLIC_CDP_PROJECT_ID,
    flag: process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET,
  };

  delete process.env.NEXT_PUBLIC_CDP_PROJECT_ID;
  delete process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET;
  if (env.projectId !== undefined) process.env.NEXT_PUBLIC_CDP_PROJECT_ID = env.projectId;
  if (env.flag !== undefined) process.env.NEXT_PUBLIC_CDP_EMBEDDED_WALLET = env.flag;

  try {
    return await import(`./cdp-config.ts?case=${Math.random()}`);
  } finally {
    for (const [key, value] of [
      ["NEXT_PUBLIC_CDP_PROJECT_ID", before.id],
      ["NEXT_PUBLIC_CDP_EMBEDDED_WALLET", before.flag],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe("the CDP gate", () => {
  test("a project id and no flag is ON, because a build can lose the flag", async () => {
    const { CDP_ENABLED } = await load({ projectId: "project-1" });
    expect(CDP_ENABLED).toBe(true);
  });

  test("the flag is a kill switch: an explicit false turns it off", async () => {
    const { CDP_ENABLED } = await load({ projectId: "project-1", flag: "false" });
    expect(CDP_ENABLED).toBe(false);
  });

  test("without a project id there is nothing to talk to", async () => {
    const { CDP_ENABLED } = await load({ flag: "true" });
    expect(CDP_ENABLED).toBe(false);
  });

  test("an empty project id is the same as a missing one", async () => {
    const { CDP_ENABLED } = await load({ projectId: "", flag: "true" });
    expect(CDP_ENABLED).toBe(false);
  });
});

import { fail, readJson } from "@/lib/api";
import { buildMarket, PantaFailure } from "@/lib/panta";

/**
 * Returns the unsigned transaction for the wallet to sign. Panta never broadcasts and
 * neither do we from here: the blockhash lives about a minute, so the client signs and
 * lands it through /api/submit immediately.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const createId = body.createId;
  if (typeof createId !== "string" || !createId.startsWith("cr_")) {
    return fail("A createId from the quote is required.");
  }

  try {
    const built = await buildMarket(createId);
    return Response.json(built);
  } catch (e) {
    if (e instanceof PantaFailure) {
      const status = e.code === "CREATE_EXPIRED" ? 410 : e.status === 401 ? 503 : 422;
      return fail(e.message, status);
    }
    return fail(e instanceof Error ? e.message.slice(0, 240) : "Build failed.", 502);
  }
}

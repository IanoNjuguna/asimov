import { fail, readJson } from "@/lib/api";
import { PantaFailure, registerMarket } from "@/lib/panta";

/**
 * Hands Panta the signature of the transaction we already broadcast. Their check is
 * fail-closed: transaction present, successful, right program, right accounts, right fee.
 * Registering twice with the same createId and signature is idempotent, so a retry after a
 * timeout is safe.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Send a JSON body.");

  const { createId, signature } = body;
  if (typeof createId !== "string" || !createId.startsWith("cr_")) {
    return fail("A createId from the quote is required.");
  }
  if (typeof signature !== "string" || signature.length < 32) {
    return fail("A transaction signature is required.");
  }

  try {
    const market = await registerMarket(createId, signature);
    return Response.json(market);
  } catch (e) {
    if (e instanceof PantaFailure) {
      const status = e.code === "CREATE_EXPIRED" ? 410 : e.code === "TX_NOT_FOUND" ? 409 : 422;
      return fail(e.code ? `${e.message} (${e.code})` : e.message, status);
    }
    return fail(e instanceof Error ? e.message.slice(0, 240) : "Registration failed.", 502);
  }
}

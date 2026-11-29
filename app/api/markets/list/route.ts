import { fail } from "@/lib/api";
import { isConfigured, listMarkets, PantaFailure } from "@/lib/panta";

/**
 * Panta's catalogue, read-only. This is not Jupiter's feed and the two are not merged: a market
 * created here lives in Panta's registry, and Jupiter only lists Polymarket.
 *
 * No key is not a failure the reader caused, so it answers a sentence they can act on rather than
 * the name of the variable that is missing on the server.
 */
export async function GET(request: Request) {
  if (!isConfigured()) {
    return fail("The other catalogue is not connected in this build.", 503);
  }

  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor") ?? undefined;
  const category = url.searchParams.get("category") ?? undefined;
  const createdBy = url.searchParams.get("createdBy") === "me" ? "me" : undefined;
  const rawStatus = url.searchParams.get("status");
  const status =
    rawStatus === "primary" || rawStatus === "secondary" || rawStatus === "resolved" || rawStatus === "cancelled"
      ? rawStatus
      : undefined;

  try {
    const page = await listMarkets({ cursor, category, status, createdBy, limit: 20 });
    return Response.json(page);
  } catch (e) {
    if (e instanceof PantaFailure) {
      return fail(e.message, e.status === 401 ? 503 : 502);
    }
    return fail(e instanceof Error ? e.message.slice(0, 240) : "Catalogue unavailable.", 502);
  }
}

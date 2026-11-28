import { NextResponse, type NextRequest } from "next/server";
import { bound, take, type Bucket } from "@/lib/rate-limit";

/**
 * The only gate in front of the API, and it is not a security boundary: there is nothing to
 * authenticate, because the wallet signature is the credential and every money path returns
 * an unsigned transaction. What this protects is the scarce resource behind the app, one
 * Jupiter key at 0.5 req/s when it is keyless.
 *
 * Two classes, because the cost is not the same. A quote poll costs one upstream read; an
 * order costs a build, a fee estimate and a position. Charging both the same would either
 * starve the poll or leave the expensive route open.
 *
 * `middleware.ts` is deprecated in this Next version; the file convention is `proxy`, and it
 * runs on the node runtime, which is why the bucket can live in module scope at all.
 */

const buckets = new Map<string, Bucket>();

const MONEY = new Set([
  "/api/order",
  "/api/execute",
  "/api/submit",
  "/api/sell",
  "/api/claim",
  "/api/close-all",
]);

/** Reads: a market page polls /api/quote every 4s, which is 15 a minute per open tab. */
const READ = { perMinute: 30, burst: 20 };
/** Orders: three in a row is a person deciding, thirty is a script. */
const WRITE = { perMinute: 6, burst: 3 };

/**
 * Behind a proxy the socket address is the proxy's, so the forwarded chain is the only useful
 * key. The leftmost entry is the client; later entries are proxies that appended to it.
 */
function clientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("cf-connecting-ip") ?? request.headers.get("x-real-ip") ?? "local";
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const limit = MONEY.has(pathname) ? WRITE : READ;

  bound(buckets);
  const verdict = take(buckets, `${clientKey(request)}:${MONEY.has(pathname) ? "w" : "r"}`, limit.perMinute, limit.burst);

  if (!verdict.ok) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${verdict.retryAfter}s.` },
      { status: 429, headers: { "Retry-After": String(verdict.retryAfter) } },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};

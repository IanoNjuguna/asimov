"use client";

/**
 * The Cloudflare Web Analytics beacon, when it is switched on.
 *
 * A client component for one reason: `NEXT_PUBLIC_*` is substituted by the bundler in client code and
 * read at request time everywhere else. In the root layout, which is a server component, the variable
 * arrived as `undefined` on the Worker even though the build had exported it, so the tag the deploy
 * resolved was never rendered. Same expression, evaluated where the value actually exists.
 *
 * Nothing is fetched and nothing renders without the token: a build with no beacon configured is a
 * silent no-op, not a request to a project that does not exist.
 */
const TOKEN = process.env.NEXT_PUBLIC_CF_BEACON;

export function Analytics() {
  if (!TOKEN) return null;

  return (
    <script
      defer
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon={JSON.stringify({ token: TOKEN, spa: true })}
    />
  );
}

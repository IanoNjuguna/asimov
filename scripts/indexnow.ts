/**
 * Tell the search engines that a page changed, instead of waiting to be crawled.
 *
 * IndexNow is one POST to one endpoint and every participating engine (Bing, Yandex, Naver, Seznam)
 * picks it up from there. Google does not implement it: Google is still Search Console and links.
 *
 * It needs proof we own the host, which is the key file sitting at the site root, and it needs the
 * URL to be live before it is submitted. So this runs after a deploy, never before: a URL that 404s
 * at submission time is a wasted ping.
 *
 * Usage:
 *   bun run indexnow                 submit everything public
 *   bun run indexnow --dry           print the payload, send nothing
 *   bun run indexnow /blog /markets  submit specific paths
 */

import { POSTS } from "../lib/posts";

const HOST = "asimov.company";
const KEY = "180d328db64bb5ff10fee983f6927fa2";
const ENDPOINT = "https://api.indexnow.org/indexnow";

/** The pages that exist without a wallet. Market pages are scoped by the venue's catalogue. */
const STATIC_PATHS = ["/", "/markets", "/about", "/blog"];

function urls(paths: string[]): string[] {
  return paths.map((p) => `https://${HOST}${p}`);
}

function targets(argv: string[]): string[] {
  const given = argv.filter((a) => !a.startsWith("-"));
  if (given.length > 0) return urls(given);
  return urls([...STATIC_PATHS, ...POSTS.map((p) => `/blog/${p.slug}`)]);
}

async function main() {
  const argv = process.argv.slice(2);
  const dry = argv.includes("--dry");
  const urlList = targets(argv);

  const payload = {
    host: HOST,
    key: KEY,
    keyLocation: `https://${HOST}/${KEY}.txt`,
    urlList,
  };

  if (dry) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  // The engines fetch the key file themselves, so a deploy that has not landed yet answers 403 and
  // the reason is invisible unless the body is read.
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });

  const body = (await res.text()).trim();
  console.log(`IndexNow ${res.status} ${res.statusText} · ${urlList.length} urls`);
  if (body) console.log(body);

  /**
   * 200 is submitted, 202 is accepted with the key still being validated. Anything else is a real
   * failure and the exit code says so, because a workflow step that silently fails is worse than no
   * step at all.
   */
  if (res.status !== 200 && res.status !== 202) {
    process.exit(1);
  }
}

await main();

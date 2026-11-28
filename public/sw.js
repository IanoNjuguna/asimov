/*
 * The service worker exists for two reasons, and caching the app is not one of them.
 *
 * 1. Android and Chrome will not offer "Install app" without a worker that has a
 *    fetch handler, so there has to be one.
 * 2. Installed apps are opened while offline more often than tabs are, and the
 *    browser's own offline error page has no way back.
 *
 * So this caches exactly one file. It never caches the app's HTML or its API
 * responses: prices are the product, and a cached price is a lie with a timestamp on
 * it. A navigation goes to the network, and only a failure falls back to the offline
 * page. Bump VERSION to retire a previous cache.
 */
const VERSION = "asimov-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll([OFFLINE]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // Navigations only, and only ours. A POST is never cached and never intercepted.
  if (request.method !== "GET" || request.mode !== "navigate") return;

  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(VERSION);
      return (await cache.match(OFFLINE)) ?? Response.error();
    }),
  );
});

const SHELL = "ziye-shell-v15";
const MEDIA = "ziye-media-v7";
const OFFLINE = "ziye-offline-v1";
const CURRENT = new Set([SHELL, MEDIA]);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(["/", "/manifest.webmanifest", "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !CURRENT.has(key) && !key.startsWith("ziye.book.") && key !== OFFLINE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function matchCached(request) {
  const options = { ignoreVary: true };
  const exact = await caches.match(request, options);
  if (exact) return exact;
  return caches.match(request, { ...options, ignoreSearch: true });
}

function corsSafe(response) {
  if (!response) return response;
  const headers = new Headers(response.headers);
  if (!headers.has("Access-Control-Allow-Origin")) {
    headers.set("Access-Control-Allow-Origin", "*");
  }
  if (!headers.has("Content-Type") && response.url) {
    const path = new URL(response.url).pathname;
    if (path.endsWith(".js")) headers.set("Content-Type", "text/javascript; charset=utf-8");
    if (path.endsWith(".css")) headers.set("Content-Type", "text/css; charset=utf-8");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function cachedNavigation(request) {
  return corsSafe(await matchCached(request))
    || corsSafe(await caches.match("/"))
    || corsSafe(await caches.match("/index.html"))
    || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  const networkFirst = request.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html")
    || (url.pathname.startsWith("/library/") && url.pathname.endsWith(".json"))
    || url.pathname === "/sw.js";
  if (networkFirst) {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(SHELL).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => (request.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith(".html")
      ? cachedNavigation(request)
      : matchCached(request).then((cached) => corsSafe(cached) || Response.error()))));
    return;
  }

  const immutable = /\.(mp3|webp|woff2?)$/.test(url.pathname) || url.pathname.startsWith("/assets/");
  if (immutable) {
    event.respondWith(matchCached(request).then((cached) => corsSafe(cached) || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(MEDIA).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => matchCached(request).then((fallback) => corsSafe(fallback) || Response.error()))));
    return;
  }

  event.respondWith(fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(SHELL).then((cache) => cache.put(request, copy));
    }
    return response;
  }).catch(() => matchCached(request).then((cached) => corsSafe(cached) || Response.error())));
});

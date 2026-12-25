const SHELL = "ziye-shell-v13";
const MEDIA = "ziye-media-v7";
const CURRENT = new Set([SHELL, MEDIA]);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(["/", "/manifest.webmanifest", "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !CURRENT.has(key) && !key.startsWith("ziye.book.") && key !== "ziye-offline-v1").map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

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
    }).catch(() => caches.match(request).then((cached) => cached || (request.mode === "navigate" ? caches.match("/") : Response.error()))));
    return;
  }

  const immutable = /\.(mp3|webp|woff2?)$/.test(url.pathname) || url.pathname.startsWith("/assets/");
  if (immutable) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(MEDIA).then((cache) => cache.put(request, copy));
      }
      return response;
    })));
    return;
  }

  event.respondWith(fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(SHELL).then((cache) => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request)));
});

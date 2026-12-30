const assets=["index.html","platform.js","editor.js","mask-worker.js","style.css","mobile.css","paint.ico","manifest.json","icon.png","icon-small.png"],version="e19b13f981503200";
// Only the static editor is cached. Never cache dropped files, blob URLs or unrelated paths.
const prefix = "vibepaint:" + self.registration.scope + ":",
  cacheName = prefix + version;
const urls = assets.map((name) => new URL(name, self.registration.scope).href);
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(urls.map((url) => new Request(url, { cache: "reload" }))),
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  url.search = "";
  const key = url.href === self.registration.scope ? urls[0] : url.href;
  if (urls.includes(key))
    e.respondWith(
      caches
        .open(cacheName)
        .then(async (cache) => (await cache.match(key)) || fetch(e.request)),
    );
});

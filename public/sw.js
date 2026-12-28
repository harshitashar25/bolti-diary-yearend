// Lets the app open with no signal. Never touches /api: health data is not kept in this cache.
const CACHE = "bolti-v2";
const PAGES = ["/app", "/listen", "/settings", "/emergency", "/illness"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PAGES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const save = (req, res) => {
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  // Built files have a hash in their name and phrases never change: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/audio/"))
    return e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => save(e.request, r))));
  // Pages: newest when online, last known when not.
  e.respondWith(
    fetch(e.request)
      .then((r) => save(e.request, r))
      .catch(async () => {
        const hit = await caches.match(e.request, { ignoreSearch: true, ignoreVary: true });
        return hit || (e.request.mode === "navigate" ? caches.match("/app") : Response.error());
      }),
  );
});

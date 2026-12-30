const CACHE_NAME = "diamondsite-shell-v12";
const SHELL_FILES = ["/", "/manifest.webmanifest", "/icons/diamond.svg"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_FILES.map(path=>new Request(path,{cache:"reload"}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("diamondsite-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/community" || url.pathname === "/community.html" || url.pathname.startsWith("/community/")) return;
  // Never cache or restore the separate InPrivate document as the regular shell.
  if (url.pathname === "/private.html" || url.pathname === "/private") return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request,{cache:"no-store"})
        .then(response => {
          if (response.ok && url.pathname === "/") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put("/", copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match("/")))
    );
    return;
  }

  if (SHELL_FILES.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request))
    );
  }
});

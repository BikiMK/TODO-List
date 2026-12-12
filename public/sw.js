const CACHE_VERSION = "focusflow-shell-v2";
const APP_SHELL_URLS = [
  "/",
  "/login/",
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/icon-maskable-192x192.png",
  "/icons/icon-maskable-512x512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => {
        // Ignore partial precache misses
      })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isSensitiveOrExternal(request) {
  const url = new URL(request.url);

  // Never intercept cross-origin requests (Firebase Auth, Firestore, Google APIs)
  if (url.origin !== self.location.origin) {
    return true;
  }

  // Never cache Firebase Auth handler paths or requests carrying auth/token params
  if (
    url.pathname.startsWith("/__/auth") ||
    url.pathname.startsWith("/api/auth") ||
    url.searchParams.has("token") ||
    url.searchParams.has("code") ||
    url.searchParams.has("apiKey")
  ) {
    return true;
  }

  return false;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET" || isSensitiveOrExternal(request)) {
    return;
  }

  // Navigation requests: network-first, fall back to cache, then offline.html
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const rootCached = await caches.match("/");
          if (rootCached) return rootCached;
          return caches.match("/offline.html");
        })
    );
    return;
  }

  // Static assets (_next/static, icons, manifest): stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

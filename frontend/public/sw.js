// NAPIER App-Shell Service Worker
// Caches ONLY static app-shell assets. Never caches live API or Supabase responses.

const CACHE_NAME = "napier-shell-v1";

function resolveShellUrls() {
  const scopeUrl = new URL(self.registration.scope);
  const base = scopeUrl.pathname.endsWith("/") ? scopeUrl.pathname : `${scopeUrl.pathname}/`;
  return [
    base,
    `${base}404.html`,
    `${base}manifest.webmanifest`,
    `${base}icons/icon-192.svg`,
    `${base}icons/icon-512.svg`,
  ];
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(resolveShellUrls())).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableShellRequest(requestUrl, scopeUrl) {
  if (requestUrl.origin !== scopeUrl.origin) return false;

  const basePath = scopeUrl.pathname.endsWith("/") ? scopeUrl.pathname : `${scopeUrl.pathname}/`;
  const path = requestUrl.pathname;

  // Never cache backend API routes or Supabase endpoints
  if (path.includes("/api/") || path.includes("/rest/v1/") || path.includes("/auth/v1/")) {
    return false;
  }

  return (
    path === basePath ||
    path === `${basePath}index.html` ||
    path === `${basePath}404.html` ||
    path === `${basePath}manifest.webmanifest` ||
    path.startsWith(`${basePath}_next/static/`) ||
    path.startsWith(`${basePath}icons/`)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);

  if (!isCacheableShellRequest(url, scopeUrl)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(scopeUrl.pathname) || caches.match(`${scopeUrl.pathname}404.html`))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

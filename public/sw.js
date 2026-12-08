const CACHE_VERSION = "v5";
const IS_DEV = new URL(self.location.href).searchParams.get("dev") === "1";

const PRECACHE = `smart-fridge-precache-${CACHE_VERSION}`;
const STATIC_CACHE = `smart-fridge-static-${CACHE_VERSION}`;
const PAGES_CACHE = `smart-fridge-pages-${CACHE_VERSION}`;
const IMAGES_CACHE = `smart-fridge-images-${CACHE_VERSION}`;

const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/offline.css",
  "/offline.js",
  "/fridge192.png",
  "/fridge512.png",
  "/manifest.webmanifest",
];

const MAX_ENTRIES = {
  [PAGES_CACHE]: 40,
  [IMAGES_CACHE]: 60,
};

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);

      await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));

      if (IS_DEV) {
        await self.skipWaiting();
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PRECACHE, STATIC_CACHE, PAGES_CACHE, IMAGES_CACHE]);

      if (IS_DEV) {
        keep.delete(STATIC_CACHE);
        keep.delete(PAGES_CACHE);
        keep.delete(IMAGES_CACHE);
      }
      const names = await caches.keys();

      await Promise.all(
        names
          .filter((name) => name.startsWith("smart-fridge") && !keep.has(name))
          .map((name) => caches.delete(name)),
      );

      try {
        await self.registration.navigationPreload?.enable();
      } catch {
      }

      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (event.data?.type !== "CACHE_PAGE" || IS_DEV) return;
  if (typeof event.data.url !== "string") return;

  const url = new URL(event.data.url, self.location.origin);

  if (url.origin !== self.location.origin) return;

  event.waitUntil(cachePage(url.href));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (IS_DEV) {
    if (request.mode === "navigate") {
      event.respondWith(networkWithOfflineFallback(event.request));
    }

    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(event));
    return;
  }

  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    event.respondWith(networkFirst(event, request, PAGES_CACHE));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (isImage(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, request, IMAGES_CACHE));
    return;
  }

  if (
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/offline.html" ||
    url.pathname === "/offline.css" ||
    url.pathname === "/offline.js" ||
    url.pathname.endsWith(".woff2")
  ) {
    event.respondWith(staleWhileRevalidate(event, request, STATIC_CACHE));
  }
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;

  try {
    payload = event.data.json();
  } catch {
    payload = { body: event.data.text() };
  }

  if (!payload || typeof payload !== "object") {
    payload = {};
  }

  const title =
    typeof payload.title === "string" && payload.title
      ? payload.title
      : "Холодильник";
  const body =
    typeof payload.body === "string" && payload.body
      ? payload.body
      : "Проверьте продукты в холодильнике.";
  const url =
    typeof payload.url === "string" && payload.url ? payload.url : "/fridge";
  const tag =
    typeof payload.tag === "string" && payload.tag
      ? payload.tag
      : "daily-summary";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/fridge192.png",
      badge: "/fridge192.png",
      tag,
      data: { url },
      timestamp: Date.now(),
    }),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      windows.forEach((client) =>
        client.postMessage({ type: "PUSH_SUBSCRIPTION_CHANGED" }),
      );
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const target = new URL(
    event.notification.data?.url || "/fridge",
    self.location.origin,
  ).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = windows.find(
        (client) => new URL(client.url).pathname === new URL(target).pathname,
      );

      if (existing) {
        await existing.focus();
        return;
      }

      await self.clients.openWindow(target);
    })(),
  );
});

async function cachePage(url) {
  const cache = await caches.open(PAGES_CACHE);

  try {
    const response = await fetch(url, {
      cache: "no-cache",
      credentials: "same-origin",
    });

    if (isCacheable(response)) {
      await cache.put(url, response.clone());
      await trimCache(PAGES_CACHE, MAX_ENTRIES[PAGES_CACHE]);
    }
  } catch {
  }
}

async function networkWithOfflineFallback(request) {
  try {
    return await fetch(request);
  } catch {
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function networkFirstNavigation(event) {
  try {
    return await networkFirst(event, event.request, PAGES_CACHE);
  } catch {
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function networkFirst(event, request, cacheName) {
  const cache = await caches.open(cacheName);

  try {
    const preloaded = event.preloadResponse
      ? await event.preloadResponse
      : undefined;
    const response = preloaded || (await fetch(request));

    if (isCacheable(response)) {
      await cache.put(request, response.clone());
      await trimCache(cacheName, MAX_ENTRIES[cacheName]);
    }

    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreVary: true });

    if (cached) return cached;

    throw error;
  }
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);

  if (cached) return cached;

  const response = await fetch(request);

  if (isCacheable(response)) {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  }

  return response;
}

async function staleWhileRevalidate(event, request, cacheName) {
  const cached = await caches.match(request);
  const update = fetch(request)
    .then(async (response) => {
      if (isCacheable(response)) {
        const cache = await caches.open(cacheName);
        await cache.put(request, response.clone());
        await trimCache(cacheName, MAX_ENTRIES[cacheName]);
      }

      return response;
    })
    .catch(() => undefined);

  event.waitUntil(update);

  if (cached) return cached;

  return (await update) || Response.error();
}

function isCacheable(response) {
  return (
    Boolean(response) &&
    response.ok &&
    response.type === "basic" &&
    response.status !== 206
  );
}

function isImage(pathname) {
  return /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(pathname);
}

async function trimCache(cacheName, maxEntries) {
  if (!maxEntries) return;

  const cache = await caches.open(cacheName);
  const keys = await cache.keys();

  if (keys.length <= maxEntries) return;

  await Promise.all(
    keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)),
  );
}

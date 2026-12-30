/* Dhikr Farm — Offline-First PWA Service Worker */
const SHELL_CACHE = "dhikr-farm-shell-v74";
const RUNTIME_CACHE = "dhikr-farm-runtime-v1";
const PRESERVED_CACHES = new Set([SHELL_CACHE, RUNTIME_CACHE]);
const MAX_RUNTIME_ENTRIES = 60;

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_RUNTIME_ENTRIES) return;
  const excess = keys.slice(0, keys.length - MAX_RUNTIME_ENTRIES);
  await Promise.all(excess.map((k) => cache.delete(k)));
}

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./favicon.png",
  "./js/data.js",
  "./js/storage.js",
  "./js/sound.js",
  "./js/sprites.js",
  "./js/farm-home.js",
  "./js/planting-field.js",
  "./js/salah.js",
  "./js/quran.js",
  "./js/dua-data.js",
  "./js/dua.js",
  "./js/app.js",
  "./assets/Gate.png",
  "./assets/grass.png",
  "./assets/image_12.png",
  "./assets/Crescent moon.svg",
  "./assets/icons/badge-96.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  // Note: og-preview.jpg is intentionally excluded from offline precache (used only by social link crawlers)
  "./assets/processed/terrain_dawn.jpg",
  "./assets/processed/terrain_noon.jpg",
  "./assets/processed/terrain_afternoon.jpg",
  "./assets/processed/terrain_sunset.jpg",
  "./assets/processed/terrain_night.jpg",
  "./assets/processed/atlas_bench.png",
  "./assets/processed/atlas_cottage.png",
  "./assets/processed/atlas_grand_oak.png",
  "./assets/processed/atlas_lamp.png",
  "./assets/processed/atlas_mosque.png",
  "./assets/processed/atlas_pavilion.png",
  "./assets/processed/obj_pergola.png",
  "./assets/processed/tree_cypress.png",
  "./assets/processed/tree_golden.png",
  "./assets/processed/tree_jasmine.png",
  "./assets/processed/tree_olive.png",
  "./assets/processed/tree_palm.png",
  "./assets/processed/tree_pomegranate.png",
  "./assets/processed/tree_sunflower.png",
  "./assets/processed/sister_portrait.png",
  "./assets/processed/sister_sit_1.png",
  "./assets/processed/sister_sit_dua.png",
  "./assets/processed/sister_down_0.png",
  "./assets/processed/sister_down_1.png",
  "./assets/processed/sister_down_2.png",
  "./assets/processed/sister_down_3.png",
  "./assets/processed/sister_left_0.png",
  "./assets/processed/sister_left_1.png",
  "./assets/processed/sister_left_2.png",
  "./assets/processed/sister_left_3.png",
  "./assets/processed/sister_right_0.png",
  "./assets/processed/sister_right_1.png",
  "./assets/processed/sister_right_2.png",
  "./assets/processed/sister_right_3.png",
  "./assets/processed/sister_up_0.png",
  "./assets/processed/sister_up_1.png",
  "./assets/processed/sister_up_2.png",
  "./assets/processed/sister_up_3.png",
  "./assets/processed/brother_portrait.png",
  "./assets/processed/brother_sit_1.png",
  "./assets/processed/brother_sit_dua.png",
  "./assets/processed/brother_down_0.png",
  "./assets/processed/brother_down_1.png",
  "./assets/processed/brother_down_2.png",
  "./assets/processed/brother_down_3.png",
  "./assets/processed/brother_left_0.png",
  "./assets/processed/brother_left_1.png",
  "./assets/processed/brother_left_2.png",
  "./assets/processed/brother_left_3.png",
  "./assets/processed/brother_right_0.png",
  "./assets/processed/brother_right_1.png",
  "./assets/processed/brother_right_2.png",
  "./assets/processed/brother_right_3.png",
  "./assets/processed/brother_up_0.png",
  "./assets/processed/brother_up_1.png",
  "./assets/processed/brother_up_2.png",
  "./assets/processed/brother_up_3.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !PRESERVED_CACHES.has(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  // Never intercept HTTP Range requests (keeps MP3 word clips & seeking 100% glitch-free on iOS/Android!)
  if (request.headers.get("range")) return;

  const url = new URL(request.url);

  // 1. Same-origin app files:
  //    - HTML / CSS / JS / manifest: network-first (always fresh when online, instant cache fallback offline!)
  //    - Art & image assets: cache-first with background refresh
  if (url.origin === self.location.origin) {
    const isCode =
      request.mode === "navigate" ||
      url.pathname.endsWith("/") ||
      /\.(?:html|css|js|webmanifest)$/i.test(url.pathname);

    if (isCode) {
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match(request).then((c) => c || caches.match("./index.html")))
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cached) => {
        const netFetch = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(request, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

  // 2. Google Fonts & Material Symbols Rounded: stale-while-revalidate for offline crisp typography & icons
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const netFetch = fetch(request)
            .then((res) => {
              if (res && res.ok) {
              cache.put(request, res.clone()).then(() => trimRuntimeCache(cache));
            }
              return res;
            })
            .catch(() => cached);
          return cached || netFetch;
        })
      )
    );
    return;
  }

  // 3. Quran text/word-by-word, Lewis timings JSON, & Salah times JSON APIs: network-first with offline cache fallback
  // (MP3 / M4A audio streams bypass SW directly so HTTP Range seeking works 100% glitch-free on iOS/Android!)
  if (
    url.hostname === "api.alquran.cloud" ||
    url.hostname === "api.qurancdn.com" ||
    url.hostname === "api.aladhan.com" ||
    (url.hostname === "dhikr-quran-audio.pages.dev" && url.pathname.endsWith(".json"))
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(request, res.clone()).then(() => trimRuntimeCache(cache));
            }
            return res;
          })
          .catch(() => cache.match(request))
      )
    );
  }
});

// 4. Background Web Push notifications (fires even when app is closed & phone is locked!)
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Dhikr Farm — Salah Time";
  const iconUrl = new URL("./assets/icons/icon-192.png", self.registration.scope).href;
  const badgeUrl = new URL("./assets/icons/badge-96.png", self.registration.scope).href;
  const options = {
    body: data.body || "Time for prayer and remembrance.",
    icon: iconUrl,
    badge: badgeUrl,
    tag: data.tag || "dhikr-salah-push",
    data: { open: data.open || "" },
    renotify: true,
    vibrate: [120, 60, 120]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const openTarget = event.notification?.data?.open || "";
  const baseUrl = self.registration.scope || "./";
  const targetUrl = openTarget ? `${baseUrl}#open=${encodeURIComponent(openTarget)}` : baseUrl;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          if (openTarget) {
            try { client.postMessage({ type: "DHIKR_OPEN", open: openTarget }); } catch (_) {}
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

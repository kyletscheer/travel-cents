// Offline support. Pages: network first, falling back to cache.
// Other assets: served from cache, refreshed in the background.
// Bump VERSION when the precache list changes.
const VERSION = 'v1';
const CACHE = 'travel-cents-' + VERSION;
const PRECACHE = [
  "./",
  "index.html",
  "style.css",
  "tailwind.css",
  "vendor/chart.umd.min.js",
  "currencyData.js",
  "script.js",
  "manifest.json",
  "icons/icon-192.png"
];
// Third-party hosts whose files are cached after first use.
const RUNTIME_HOSTS = [];
// Hosts whose data should be fresh when online but still work offline.
const NETWORK_FIRST_HOSTS = ["open.er-api.com"];

self.addEventListener('install', (e) => {
  const remote = PRECACHE.filter((u) => u.startsWith('http'));
  const local = PRECACHE.filter((u) => !u.startsWith('http'));
  e.waitUntil(
    caches.open(CACHE)
      // Local files must cache; CDN files are best-effort so a CDN hiccup can't block install.
      .then((c) => c.addAll(local).then(() => Promise.allSettled(remote.map((u) => c.add(u)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('travel-cents-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function store(req, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}

async function networkFirst(req) {
  try {
    return store(req, await fetch(req));
  } catch (err) {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (req.mode === 'navigate') return caches.match('./');
    throw err;
  }
}

async function staleWhileRevalidate(req) {
  const cached = await caches.match(req);
  const network = fetch(req).then((res) => store(req, res)).catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' || NETWORK_FIRST_HOSTS.includes(url.hostname)) {
    e.respondWith(networkFirst(req));
  } else if (url.origin === self.location.origin || RUNTIME_HOSTS.includes(url.hostname)) {
    e.respondWith(staleWhileRevalidate(req));
  }
  // Everything else (analytics, links out) goes straight to the network.
});

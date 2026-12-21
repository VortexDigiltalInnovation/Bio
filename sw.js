/* Bio PWA Service Worker — v4.3.0-ukiyo
 * - HTML / navigations: network-first → cache fallback (shell)
 * - Static assets: cache-first
 * - Update UX: postMessage BIO_SW_UPDATE / BIO_SW_ACTIVATED
 * - App can send { type: 'SKIP_WAITING' } after user confirms
 * - Seed photos (./photos/*.jpg) precached; runtime photos live in IndexedDB
 * - Bottom nav always visible on mobile
 * - Multi-style UI skins (cyber / botanical / frost / terracotta)
 * - Photographic meal cards with ingredient thumbs
 * - Corrected duplicate seed photos (rev 2)
 * - Skin Ukiyo-e (default)
 */
const CACHE_NAME = 'bio-pwa-v4.3.0-ukiyo';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon-64.png',
  './favicon-32.png',
  './photos/alici.jpg',
  './photos/arancia.jpg',
  './photos/avena.jpg',
  './photos/bietole.jpg',
  './photos/borlotti.jpg',
  './photos/bresaola.jpg',
  './photos/broccoli.jpg',
  './photos/cannellini.jpg',
  './photos/cappuccio.jpg',
  './photos/carote.jpg',
  './photos/cavolfiore.jpg',
  './photos/cavolo_nero.jpg',
  './photos/ceci.jpg',
  './photos/cicoria.jpg',
  './photos/farro.jpg',
  './photos/finocchi.jpg',
  './photos/fiocchi_latte.jpg',
  './photos/hummus.jpg',
  './photos/insalata.jpg',
  './photos/lenticchie.jpg',
  './photos/limone.jpg',
  './photos/mandorle.jpg',
  './photos/manzo.jpg',
  './photos/mela.jpg',
  './photos/merluzzo.jpg',
  './photos/nasello.jpg',
  './photos/noci.jpg',
  './photos/orzo.jpg',
  './photos/pane_int.jpg',
  './photos/pasta_int.jpg',
  './photos/pera.jpg',
  './photos/pollo.jpg',
  './photos/porro.jpg',
  './photos/radicchio.jpg',
  './photos/riso_int.jpg',
  './photos/sarde.jpg',
  './photos/sgombro.jpg',
  './photos/skyr.jpg',
  './photos/spinaci.jpg',
  './photos/tacchino.jpg',
  './photos/tempeh.jpg',
  './photos/tofu.jpg',
  './photos/tonno_nat.jpg',
  './photos/uova.jpg',
  './photos/verza.jpg',
  './photos/yogurt_greco.jpg',
  './photos/yogurt_soia.jpg',
  './photos/zucca.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        PRECACHE.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[Bio SW] precache failed:', url, err && err.message);
          })
        )
      )
    )
  );
  // Do NOT skipWaiting here — let the page prompt the user first.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
          clients.forEach((c) =>
            c.postMessage({ type: 'BIO_SW_ACTIVATED', cache: CACHE_NAME })
          );
        })
      )
  );
});

function isNavigationRequest(request) {
  return (
    request.mode === 'navigate' ||
    (request.method === 'GET' &&
      request.headers.get('accept') &&
      request.headers.get('accept').includes('text/html'))
  );
}

function isStaticAsset(url) {
  const p = url.pathname;
  return (
    /\.(png|svg|ico|webp|css|js)$/i.test(p) ||
    p.endsWith('manifest.json')
  );
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) {
      cache.put(request, fresh.clone());
    }
    return fresh;
  } catch (err) {
    const cached =
      (await cache.match(request)) ||
      (await cache.match('./index.html')) ||
      (await cache.match('./'));
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) {
    cache.put(request, fresh.clone());
  }
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (isNavigationRequest(request)) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (data.type === 'CLIENT_VERSION' && event.source) {
    event.source.postMessage({ type: 'BIO_SW_VERSION', cache: CACHE_NAME });
  }
});

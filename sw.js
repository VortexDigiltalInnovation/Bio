const CACHE = 'neura-pages-21.7';
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable.png',
  './assets/avatar_neura.png',
  './assets/card_due_chiacchiere.png',
  './assets/card_stazione.png',
  './assets/card_aeroporto.png',
  './assets/card_ristorante.png',
  './assets/card_hotel.png',
  './assets/card_grammatica.jpg',
  './assets/card_viaggi.jpg',
  './assets/card_lavoro.jpg',
  './assets/card_quotidiano.jpg',
  './assets/card_esami.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  // Solo GET dello stesso sito: le chiamate al worker AI e a /api non si toccano
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  const store = (res) => {
    if (res && res.ok && res.type === 'basic') { const clone = res.clone(); caches.open(CACHE).then((c) => c.put(req, clone)); }
    return res;
  };

  if (/\/(assets|icons)\//.test(url.pathname)) {
    // Immagini e icone: prima la cache, la rete solo se manca
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(store)));
    return;
  }
  // Pagina, script e manifest: prima la rete (sempre aggiornati), la cache solo offline
  e.respondWith(
    fetch(req).then(store).catch(() =>
      caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
    )
  );
});

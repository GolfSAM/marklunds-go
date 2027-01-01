/* Gör att appen öppnas även utan nät. Hämtar alltid det nyaste när nätet finns.
   Rör aldrig sparade spel. */
const LAGER = 'marklunds-go-app-5';
const FILER = [
  './', 'index.html', 'style.css', 'rakna.js', 'lagring.js', 'delning.js', 'qr.js', 'korsord.js', 'bord.js', 'app.js',
  'manifest.webmanifest', 'ikoner/ikon-180.png', 'ikoner/ikon-192.png', 'ikoner/ikon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(LAGER)
    .then((c) => c.addAll(FILER.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((namn) => Promise.all(namn.filter((n) => n.startsWith('marklunds-go-app-') && n !== LAGER).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const lager = await caches.open(LAGER);
    try {
      const svar = await fetch(e.request.url, { cache: 'no-cache' });
      if (svar.ok) await lager.put(e.request.url, svar.clone());
      return svar;
    } catch (fel) {
      return (await lager.match(e.request.url, { ignoreSearch: true })) || (await lager.match('index.html')) || Response.error();
    }
  })());
});

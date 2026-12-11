// Funciona offline em campo. Rede primeiro (para sempre pegar a versão nova), cache como reserva.
const CACHE = 'calc-ecr-v9';
const ARQUIVOS = ['./', 'index.html', 'css/style.css?v=9', 'js/catalogo.js?v=9', 'js/calc.js?v=9', 'js/app.js?v=9', 'manifest.webmanifest', 'icons/icon.svg', 'img/logo-solturi.png', 'img/logo-solturi-branco.png', 'fonts/barlow-400.woff2', 'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-semi-condensed-600.woff2', 'fonts/barlow-semi-condensed-700.woff2', 'fonts/ibm-plex-mono-400.woff2', 'fonts/ibm-plex-mono-500.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

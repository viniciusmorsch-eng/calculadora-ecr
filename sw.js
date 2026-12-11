// Funciona offline em campo. Rede primeiro (para sempre pegar a versão nova), cache como reserva.
const CACHE = 'calc-ecr-v4';
const ARQUIVOS = ['./', 'index.html', 'css/style.css?v=4', 'js/calc.js?v=4', 'js/app.js?v=4', 'manifest.webmanifest', 'icons/icon.svg', 'fonts/outfit-latin.woff2', 'fonts/outfit-latin-ext.woff2'];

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

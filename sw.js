/* Minhas Finanças — service worker: deixa o app abrir sem internet.
   Estratégia: rede primeiro (sempre pega a versão nova) e, se estiver offline, usa a cópia guardada.
   Só guarda arquivos do próprio site; nunca toca no Supabase nem nas fontes. */
const CACHE = 'minhas-financas-v1';
const SHELL = ['./', './index.html', './app/index.html', './css/base.css', './css/app.css', './css/site.css',
  './js/core.js', './js/storage.js', './js/charts.js', './js/sync.js', './js/cloud.js', './js/app.js',
  './assets/favicon.svg', './assets/icon-192.png', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./app/index.html')))
  );
});

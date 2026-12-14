/**
 * Service Worker: App läuft nach dem ersten Öffnen ohne Netz.
 * Bei jeder Änderung an App-Dateien CACHE_VERSION hochzählen – die App zeigt dann „Nova verzija · Osvježi“.
 */
var CACHE_VERSION = 'drvo-v18';
var SHELL = ['./', 'index.html', 'styles.css', 'db.js', 'racun.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/logo-unique.svg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE_VERSION).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    // nur eigene Caches löschen – unter derselben Adresse liegt auch Seona Eko (Offline-Karte!)
    return Promise.all(keys.filter(function (k) { return k.indexOf('drvo-') === 0 && k !== CACHE_VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then(function (hit) { return hit || fetch(req); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || fetch(req); }));
});

/* Trapdoor Blitz service worker: makes repeat visits load instantly and lets
   the game open offline (Play vs Computer works without a connection).
   Pages: network first (so updates arrive at once), cache as a fallback.
   Files with ?v= and fonts/Firebase scripts: cache first, refreshed in the background. */
var CACHE = 'tb-8.21.0';
var CORE = ['./', './index.html', './style.min.css?v=8.21.0', './game-logic.min.js?v=8.21.0', './net.min.js?v=8.21.0', './app.min.js?v=8.21.0', './arcade.min.js?v=8.21.0',
  './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // Never cache the live database or sign-in traffic.
  if (/firebaseio\.com|firebasedatabase\.app|googleapis\.com\/identitytoolkit|securetoken|accounts\.google/.test(url.href)) return;
  var sameOrigin = url.origin === self.location.origin;
  var staticCdn = /gstatic\.com|fonts\.googleapis\.com|cdn\.jsdelivr\.net/.test(url.host);
  if (!sameOrigin && !staticCdn) return;
  // The landing page (/welcome/) and its videos are left to the browser, never cached here.
  var scopePath = new URL(self.registration.scope).pathname;
  if (sameOrigin && url.pathname.indexOf(scopePath + 'welcome/') === 0) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
      return res;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});

// Tapping an invite alert opens (or focuses) the game and joins the room.
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('navigate' in list[i]) return list[i].navigate(url).then(function (c) { return c && c.focus(); }); }
    return self.clients.openWindow(url);
  }));
});

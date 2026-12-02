/* Markt-Digest service worker.
 * - App shell: pre-cached, served network-first (so a push of new code shows up), cache as offline fallback.
 * - index.json and editions/*.json: network-first with HTTP-cache bypass, cache fallback offline.
 * - assets/* (images, immutable per edition) and icons: cache-first.
 * All paths are relative to the SW scope, so it works under /<repo>/ on GitHub Pages.
 */
var SHELL = "md-shell-v10";
var DATA = "md-data-v1";
var SHELL_FILES = ["./", "index.html", "style.css", "app.js", "manifest.json",
  "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-192.png", "icons/icon-maskable-512.png",
  "icons/favicon-32.png", "icons/favicon.svg", "icons/apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return c.addAll(SHELL_FILES.map(function (f) { return new Request(f, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== SHELL && k !== DATA; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function networkFirst(req, cacheName) {
  return fetch(new Request(req, { cache: "no-cache" })).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(cacheName).then(function (c) { c.put(stripBust(req), copy); }); }
    return res;
  }).catch(function () {
    return caches.match(stripBust(req), { ignoreSearch: false }).then(function (hit) {
      return hit || caches.match(req, { ignoreSearch: true });
    });
  });
}
function stripBust(req) {
  var u = new URL(req.url);
  u.searchParams.delete("t");
  return new Request(u.toString());
}
function cacheFirst(req, cacheName) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(cacheName).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  var path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (path.indexOf("assets/") === 0 || path.indexOf("icons/") === 0) {
    e.respondWith(cacheFirst(req, path.indexOf("assets/") === 0 ? DATA : SHELL));
  } else if (path === "index.json" || path.indexOf("editions/") === 0) {
    e.respondWith(networkFirst(req, DATA));
  } else if (req.mode === "navigate") {
    e.respondWith(networkFirst(new Request("index.html"), SHELL).then(function (r) { return r || caches.match("index.html"); }));
  } else {
    e.respondWith(networkFirst(req, SHELL));
  }
});

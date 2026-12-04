/* Markt-Digest service worker.
 * - App shell: pre-cached, served network-first (so a push of new code shows up), cache as offline fallback.
 * - index.json, breaking.json and editions/*.json: network-first with HTTP-cache bypass, cache fallback offline.
 * - assets/* (images, immutable per edition) and icons: cache-first.
 * All paths are relative to the SW scope, so it works under /<repo>/ on GitHub Pages.
 */
var SHELL = "md-shell-v15";
var META = "md-meta"; /* seen state written by the page, read here for the badge check */
var DATA = "md-data-v1";
var SHELL_FILES = ["./", "index.html", "style.css", "app.js", "manifest.json",
  "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-192.png", "icons/icon-maskable-512.png",
  "icons/favicon-32.png", "icons/favicon.svg", "icons/apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return c.addAll(SHELL_FILES.map(function (f) { return new Request(f, { cache: "reload" }); }));
  }).then(function () {
    /* First install: take control now. An update waits until the page posts
       md-skip-waiting (cold start at the top, or the reader taps «Neue Version»). */
    if (!self.registration.active) return self.skipWaiting();
  }));
});
self.addEventListener("message", function (e) {
  if (e.data === "md-skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== SHELL && k !== DATA && k !== META; }).map(function (k) { return caches.delete(k); }));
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
  } else if (path === "index.json" || path === "breaking.json" || path.indexOf("editions/") === 0) {
    e.respondWith(networkFirst(req, DATA));
  } else if (req.mode === "navigate") {
    e.respondWith(networkFirst(new Request("index.html"), SHELL).then(function (r) { return r || caches.match("index.html"); }));
  } else {
    e.respondWith(networkFirst(req, SHELL));
  }
});

/* ---------- badge check (Periodic Background Sync, Chrome/Android and desktop only; Safari has no such API) ----------
   Compares the newest edition and the active breaking items with the "seen" state the page wrote to Cache Storage.
   Sets the app badge where the Badging API exists in the worker, and shows one silent local notification if the reader granted
   notification permission (on Android that is what puts the dot on the icon). No server and no push subscription involved. */
function mdCheck() {
  var base = new URL(self.registration.scope);
  var get = function (p) { return fetch(new Request(new URL(p, base).toString() + "?t=" + Date.now(), { cache: "no-cache" })).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
  return Promise.all([get("index.json"), get("breaking.json"), caches.open(META).then(function (c) { return c.match("seen.json"); }).then(function (r) { return r ? r.json() : null; })]).then(function (v) {
    var idx = v[0], brk = v[1], seen = v[2];
    if (!idx || !seen) return { unread: false, reason: !seen ? "no seen state (app not opened yet)" : "offline" };
    var newest = idx.editions && idx.editions[0] && idx.editions[0].id;
    var now = Date.now();
    var items = ((brk && brk.items) || []).filter(function (i) { return !i.test && Date.parse(i.expires) > now && (seen.breaking || []).indexOf(i.id) < 0; });
    var unread = (newest && seen.edition !== newest) || items.length > 0;
    var body = items.length ? items[0].headline : "Neue Ausgabe verfügbar";
    var jobs = [];
    if (unread) {
      if (self.navigator && self.navigator.setAppBadge) jobs.push(self.navigator.setAppBadge(1).catch(function () {}));
      if (self.Notification && self.Notification.permission === "granted") {
        jobs.push(self.registration.showNotification(items.length ? "Breaking News" : "Markt-Digest", { body: body, tag: "md-new", silent: true, icon: "icons/icon-192.png", badge: "icons/favicon-32.png" }).catch(function () {}));
      }
    }
    return Promise.all(jobs).then(function () { return { unread: unread, newest: newest, breaking: items.map(function (i) { return i.id; }), body: body }; });
  });
}
self.addEventListener("periodicsync", function (e) { if (e.tag === "md-check") e.waitUntil(mdCheck()); });
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(function (cs) { return cs.length ? cs[0].focus() : self.clients.openWindow("./"); }));
});

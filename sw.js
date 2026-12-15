/* Service Worker: Offline-Faehigkeit fuer den Normen-Atlas (Cache-first, Version ueber CACHE_NAME) */
var CACHE_NAME = "normen-atlas-v1";
var KERN_DATEIEN = [
  "./", "./index.html", "./css/style.css", "./css/dosis.css", "./css/print.css",
  "./js/app.js", "./js/map.js", "./js/detail.js", "./js/cluster.js", "./js/palette.js",
  "./manifest.webmanifest", "./img/logo-dosis.svg",
  "./data/normen/manifest.json", "./data/normen/verbindungen.json"
];

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(KERN_DATEIEN).catch(function () { /* einzelne Dateien duerfen fehlen */ });
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    caches.keys().then(function (namen) {
      return Promise.all(namen.map(function (n) {
        if (n !== CACHE_NAME) return caches.delete(n);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (ev) {
  if (ev.request.method !== "GET") return;
  ev.respondWith(
    caches.match(ev.request).then(function (treffer) {
      if (treffer) return treffer;
      return fetch(ev.request).then(function (antwort) {
        if (antwort.ok && new URL(ev.request.url).origin === self.location.origin) {
          var kopie = antwort.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(ev.request, kopie); });
        }
        return antwort;
      }).catch(function () {
        return caches.match("./index.html");
      });
    })
  );
});

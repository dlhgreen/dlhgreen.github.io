
/*
 * Club Race Timer — service worker
 *
 * Caches the application files so the app can
 * be opened without an internet connection.
 */

"use strict";

const CACHE_NAME = "club-race-timer-v2";

const APP_FILES = [
    "./",
    "./index.html",
    "./css/styles.css",
    "./js/app.js",
    "./js/import.js",
    "./js/race.js",
    "./js/export.js"
];

// Install: cache the application files.
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_FILES))
    );
});

// Activate: remove older application caches.
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(cacheNames =>
            Promise.all(
                cacheNames
                    .filter(name =>
                        name.startsWith("club-race-timer-") &&
                        name !== CACHE_NAME
                    )
                    .map(name => caches.delete(name))
            )
        )
    );
});

// Fetch: use the cached files when offline.
self.addEventListener("fetch", event => {
    if (event.request.method !== "GET") return;

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            return cachedResponse ||
                fetch(event.request);
        })
    );
});


/*
 * Time Trial Timer — service worker
 *
 * Caches the application files so the app can
 * be opened without an internet connection.
 */

"use strict";

const CACHE_NAME = "time-trial-timer-v1";

const APP_FILES = [
    "./",
    "./index.html",
    "./manifest.json",
    "./css/styles.css",
    "./js/app.js",
    "./js/import.js",
    "./js/race.js",
    "./js/export.js",

    // App icons
    "./icons/ClubLogoRed.png",
    "./icons/apple-touch-icon.png",
    "./icons/icon-192.png",
    "./icons/icon-512.png"
];


// --------------------------------------------------
// Install
// --------------------------------------------------

/*
 * Cache the application files.
 */
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_FILES))
    );
});


// --------------------------------------------------
// Activate
// --------------------------------------------------

/*
 * Remove older caches belonging to this app.
 */
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(cacheNames =>
            Promise.all(
                cacheNames
                    .filter(name =>
                        (
                            name.startsWith("time-trial-timer-") ||
                            name.startsWith("club-race-timer-")
                        ) &&
                        name !== CACHE_NAME
                    )
                    .map(name => caches.delete(name))
            )
        )
    );
});


// --------------------------------------------------
// Fetch
// --------------------------------------------------

/*
 * Use cached files when offline.
 */
self.addEventListener("fetch", event => {
    if (event.request.method !== "GET") return;

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            return cachedResponse ||
                fetch(event.request);
        })
    );
});

// The first skate app was here until January 2027, and kept a copy of itself on phones. This takes that copy away, and then itself.
// It has to stay online: a phone only notices when it comes back. Your rides, garage and photos are somewhere else and stay, and so does a trip kept by a city.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (/^(app$|pack-|looks-)/.test(name)) await caches.delete(name);
  await self.registration.unregister();
})()));

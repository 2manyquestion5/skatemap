// Keeps the atlas going when the signal goes away. The newest version is always tried first; what was kept is only used when the internet does not answer.
// What is kept: the app itself and the part of the city around your trip, from the moment you press Go. It stays on this device, and the next trip replaces it.
const KEPT = "atlas-trip";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("message", (event) => event.waitUntil((async () => {
  if (event.data?.kind !== "keep") return; const cache = await caches.open(KEPT), want = new Set(event.data.list.filter((one) => one.startsWith(self.registration.scope))); let bytes = 0, missing = 0;
  for (const old of await cache.keys()) if (!want.has(old.url)) await cache.delete(old);
  const todo = [...want], work = async () => { for (let one = todo.pop(); one; one = todo.pop()) { try { const had = await cache.match(one), answer = had ?? await fetch(one); if (!answer.ok) throw new Error(one); if (!had) await cache.put(one, answer.clone()); bytes += (await answer.arrayBuffer()).byteLength; } catch { missing++; } } }; await Promise.all([work(), work(), work(), work()]);
  event.source?.postMessage({ kind: "kept", bytes, missing, count: want.size });
})()));
self.addEventListener("fetch", (event) => {
  const { url, method } = event.request; if (method !== "GET" || !url.startsWith(self.registration.scope) || /\/(live)\//.test(url)) return;
  event.respondWith((async () => {
    const kept = async () => (await caches.open(KEPT)).match(event.request, { ignoreSearch: event.request.mode === "navigate" }); let slow = 0;
    try { return await new Promise((done, fail) => { slow = setTimeout(async () => { const old = await kept(); if (old) done(old); }, 5000); fetch(event.request).then(done, fail); }); }
    catch (error) { const old = await kept(); if (old) return old; throw error; } finally { clearTimeout(slow); }
  })());
});

// Lets the app start without internet: it keeps a copy of the app's own files. The newest version
// is always tried first. The area packs are kept by js/pack.js.
const KEPT = "app";
const FILES = ["./", "skate.html", "front.css", "front.js", "guide.css", "old.html", "style.css", "manifest.json", "vendor/maplibre-gl.css", "vendor/maplibre-gl.js", "vendor/pmtiles.js",
  "vendor/type/rubik.woff2", "vendor/type/shrikhand.woff2",
  "vendor/fonts/Liberation Sans Regular/0-255.pbf", "vendor/fonts/Liberation Sans Regular/256-511.pbf",
  ...["app", "card", "carry", "drawings", "garage", "gear", "ideas", "look", "map", "network", "pack", "page", "pocket", "preferences", "recorder", "ride", "roughness", "routes", "search", "sound", "store", "strip", "wishes"]
    .map((name) => "js/" + name + ".js"),
  ...["boards", "city", "data", "drawer", "facts", "finder", "hang", "live", "main", "outside", "paving", "reports", "roll", "sheet", "side", "spots", "streets", "town", "way", "you"]
    .map((name) => "js/guide/" + name + ".js")];

self.addEventListener("install", (event) => event.waitUntil(
  caches.open(KEPT).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const { url, method } = event.request;
  if (method !== "GET" || !url.startsWith(self.registration.scope) || /\/(packs|live|city|groningen|longbeach|santabarbara|pasadena|downtownla)\//.test(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(KEPT);
    try {
      const answer = await fetch(event.request);
      if (answer.ok) await cache.put(event.request, answer.clone());
      return answer;
    } catch (error) {
      const kept = await cache.match(event.request, { ignoreSearch: true });
      if (kept) return kept;
      throw error;
    }
  })());
});

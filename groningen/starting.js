// Looks after the waiting screen. It is no module, so that it also works when the modules do not come in.
// It says what is wrong, and goes on by itself when the map can be reached again. Nothing you saved is touched here.
(() => {
  const wait = document.getElementById("wait"), says = wait.querySelector("span"), local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname), begun = Date.now();
  let wrong = "", trace = "", away = false, shown = "", timer = 0;
  const ready = () => !!window.atlas;
  // What was asked for and did not answer yet. Only watched until the map is there; then everything is put back as it was.
  const open = new Map(), undo = []; let count = 0;
  const watch = (name) => { const id = ++count; open.set(id, [name, Date.now()]); return () => open.delete(id); };
  const wrap = (on, key, make) => { const was = on?.[key]; if (typeof was !== "function") return; on[key] = make(was); undo.push(() => { on[key] = was; }); };
  const short = (address) => String(address?.url ?? address).replace(location.origin, "").slice(0, 80);
  wrap(window, "fetch", (was) => function (what, ...rest) { const done = watch("file " + short(what)), answer = was.call(window, what, ...rest); answer.then(done, done); return answer; });
  wrap(window, "createImageBitmap", (was) => function (...all) { const done = watch("picture"), answer = was.apply(window, all); answer.then(done, done); return answer; });
  const asking = (name) => (was) => function (...all) { const done = watch(name(this, all)), ask = was.apply(this, all); for (const kind of ["success", "error"]) ask.addEventListener(kind, done); return ask; };
  if (window.indexedDB) { wrap(IDBFactory.prototype, "open", asking((_, [name]) => "storage " + name)); for (const kind of ["get", "getAll", "put", "openCursor"]) wrap(IDBObjectStore.prototype, kind, asking((store) => "storage " + store.name + " " + kind)); }
  // Shown on the screen, for you to pass on. Names of steps only, nothing of what you saved. It is not sent anywhere.
  const details = () => { let city = new URLSearchParams(location.search).get("city"); try { city ??= localStorage.getItem("atlas3-city"); } catch { /* not known */ } return [
    "city: " + (city ?? "none") + ", map read: " + (document.getElementById("waitname").textContent === "City atlas" ? "no" : "yes") + ", screen: " + document.visibilityState + ", helper: " + (navigator.serviceWorker?.controller ? "yes" : "no") + ", after " + Math.round((Date.now() - begun) / 1000) + " s",
    "waiting for: " + ([...open.values()].slice(0, 8).map(([name, at]) => name + " (" + Math.round((Date.now() - at) / 1000) + " s)").join("; ") || "nothing that is known"), ...(trace ? ["error: " + trace] : [])].join("\n"); };
  // Never answered from what was kept for a trip: sw.js leaves live/ alone. A 404 is an answer too.
  const reached = async () => { const stop = new AbortController(), late = setTimeout(() => stop.abort(), 6000); try { await fetch("live/here", { cache: "no-store", signal: stop.signal }); return true; } catch { return false; } finally { clearTimeout(late); } };
  const button = (name, act) => { const one = document.createElement("button"); one.type = "button"; one.textContent = name; one.onclick = act; return one; };
  const again = () => location.reload();
  // Forgets only the copy of the map that was kept for a trip. Your rides, photos and answers are somewhere else.
  const forget = async () => { try { for (const one of await navigator.serviceWorker?.getRegistrations() ?? []) if (one.scope === new URL("./", location.href).href) await one.unregister(); await caches.delete("atlas-trip"); } catch { /* then only try again */ } };
  const fresh = async () => { await Promise.race([forget(), new Promise((done) => setTimeout(done, 3000))]); again(); };
  function tell(kind, title, lines, buttons) {
    if (shown === kind) return; shown = kind; says.textContent = title; wait.querySelector("#stuck")?.remove();
    const box = document.createElement("div"); box.id = "stuck"; box.setAttribute("role", "status"); for (const line of lines.filter(Boolean)) { const p = document.createElement("p"); p.textContent = line; box.append(p); } const row = document.createElement("div"); row.append(...buttons); box.append(row); wait.append(box);
    if (kind === "away") return; const now = new URLSearchParams(location.search).get("city"), other = document.createElement("p"); other.textContent = "Or open another city:"; const cities = document.createElement("div");
    for (const [id, name] of local ? [["groningen", "Groningen"], ["santa-barbara", "Santa Barbara"], ["long-beach", "Long Beach"], ["pasadena", "Pasadena"], ["downtown-la", "Downtown LA"]] : []) if (id !== now) { const to = button(name, () => { try { localStorage.setItem("atlas3-city", id); } catch { /* the address is enough */ } location.search = "?city=" + id; }); to.className = "quiet"; cities.append(to); }
    if (cities.childElementCount) box.append(other, cities); const what = document.createElement("pre"); what.id = "stuckwhy"; what.textContent = details(); box.append(what);
  }
  async function look() {
    if (ready()) return stop(); const what = document.getElementById("stuckwhy"); if (what && !String(getSelection())) what.textContent = details(); const long = Date.now() - begun; if (!wrong && !away && long < 12000) return;
    const there = await reached(); if (ready()) return stop();
    if (!there) { away = true; return tell("away", "The map can’t be reached", [local ? "Is the black window of start.bat still open? If not, run start.bat again." : "Check your internet.", "This page goes on by itself as soon as the map is there."], [button("Try again", again)]); }
    if (away) return again();
    if (wrong) return tell("wrong", "Something went wrong while loading", [wrong, "What you saved is still there."], [button("Try again", again), button("Load the map fresh", fresh)]);
    tell("slow", "This takes longer than usual", ["If it stays like this, close other tabs with this map and try again."], [button("Try again", again), button("Load the map fresh", fresh)]);
  }
  const note = (text, stack) => { if (ready()) return; trace ||= String(stack ?? text).replaceAll(location.origin, "").slice(0, 900); wrong ||= String(text).slice(0, 200); look(); };
  const failed = (event) => note(event.target?.tagName === "SCRIPT" ? "A part of the app did not come in." : event.message || "A part of the app did not come in.", event.target?.src ?? event.error?.stack), refused = (event) => note(event.reason?.message ?? event.reason ?? "Unknown", event.reason?.stack);
  const stop = () => { clearInterval(timer); for (const back of undo.splice(0)) back(); removeEventListener("error", failed, true); removeEventListener("unhandledrejection", refused); wait.querySelector("#stuck")?.remove(); };
  addEventListener("error", failed, true); addEventListener("unhandledrejection", refused); timer = setInterval(look, 3000);
})();

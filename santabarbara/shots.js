// Your own photos. One store for all of them: what they belong to is a thing (a spot, a place, a street, a building, a report, an event), not a loose dot.
// They stay in this browser until you tick them on the page to share. Made smaller here, and without what the camera wrote in the file.
// What the camera wrote is read once, before that, and only this is kept beside the photo: the day, the part of the day, the phone, the lens, the zoom and the direction.
// Never a serial number, never the name of the owner, never the exact time.
import * as store from "./app/js/store.js";
import { CITY, toMap, toEarth } from "./world.js";

const MOST = 1600, NEW = "new"; let ui = null;
const all = new Map(), taken = new Map();                  // what it belongs to -> photos; and where a photo was taken, only as long as the app is open
const put = (one) => all.set(one.ref, [...(all.get(one.ref) ?? []), { ...one, url: URL.createObjectURL(one.blob) }]);
await store.ready();
for (const one of (await store.all("photos").catch(() => [])).sort((a, b) => a.added - b.added)) put(one);
// Until December 2026 photos of a spot or a place were kept in a store of their own, by where they lay. They are copied once, and that store stays as it was.
export const placeRef = ({ x, z }) => "at/" + CITY + "/" + Math.round(x / 3) + "/" + Math.round(z / 3);
const old = () => new Promise((done) => { const ask = indexedDB.open("atlas-photos", 1); ask.onupgradeneeded = () => ask.result.createObjectStore("photos", { keyPath: "id" }).createIndex("at", "at"); ask.onerror = () => done(null); ask.onsuccess = () => { const db = ask.result, get = db.transaction("photos").objectStore("photos").getAll(); get.onsuccess = () => { db.close(); done(get.result); }; get.onerror = () => { db.close(); done(null); }; }; });
if (store.lasting && !store.read("atlas-photos-moved", false)) {
  const had = await old(), here = new Set([...all.values()].flat().map((one) => one.id)); let fine = !!had;
  for (const { id, at, blob, when } of had ?? []) { if (here.has("old/" + id)) continue; const one = { id: "old/" + id, ref: "at/" + at, blob, added: Date.parse(when) || 0, date: when }; try { await store.save("photos", one); put(one); } catch { fine = false; } }
  if (fine) store.keep("atlas-photos-moved", true);
}

export const of = (...refs) => [...new Set(refs)].flatMap((ref) => all.get(ref) ?? []);
export const refs = () => [...all.keys()].filter((ref) => all.get(ref).length);
export const every = () => [...all.values()].flat();
export const drafts = () => of(NEW);
const save = ({ url, ...one }) => store.save("photos", one);
export async function add(ref, file) {
  const about = await readCamera(file).catch(() => ({})); let image; try { image = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("This photo can’t be read here. Use a JPG or PNG."); }
  const { spot, ...camera } = about, blob = await smaller(image), one = { id: crypto.randomUUID(), ref, blob, added: Date.now(), date: camera.day ?? new Date().toISOString().slice(0, 10), camera };
  try { await save(one); } catch { throw new Error("There is no room left for photos in this browser."); } put(one); if (spot) taken.set(one.id, spot); return one;
}
async function smaller(image) { const k = Math.min(1, MOST / Math.max(image.width, image.height)), page = document.createElement("canvas"); page.width = Math.round(image.width * k); page.height = Math.round(image.height * k); page.getContext("2d").drawImage(image, 0, 0, page.width, page.height); image.close(); return new Promise((done, fail) => page.toBlob((blob) => (blob ? done(blob) : fail(new Error("no picture"))), "image/jpeg", 0.85)); }
export async function remove(one) { await store.remove("photos", one.id); URL.revokeObjectURL(one.url); all.set(one.ref, (all.get(one.ref) ?? []).filter((each) => each.id !== one.id)); taken.delete(one.id); }
// What you say about one photo: how much goes along, what it may be used for, and the picture itself after you blurred something.
export async function change(one, about) { const next = { ...one, ...about }; if (about.blob) { URL.revokeObjectURL(one.url); next.url = URL.createObjectURL(about.blob); } await save(next); all.set(one.ref, all.get(one.ref).map((each) => (each.id === one.id ? next : each))); return next; }
// A photo goes along when the thing it belongs to got another name.
export async function move(one, ref) { await save({ ...one, ref }); all.set(one.ref, all.get(one.ref).filter((each) => each.id !== one.id)); all.set(ref, [...(all.get(ref) ?? []), { ...one, ref }]); }
// The photos you took before you said what they are about.
export async function give(ref) { for (const one of drafts()) await move(one, ref); }
export const takenAt = () => { for (const one of drafts()) if (taken.has(one.id)) { const [lon, lat] = taken.get(one.id), [x, z] = toMap(lon, lat); return { x, z }; } return null; };

// ---------------------------------------------------------------- what the camera wrote

const PART = (hour) => (hour < 6 ? "night" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : hour < 22 ? "evening" : "night");
// Only a JPEG, and only these fields. Whatever else is in there is not looked at.
export async function readCamera(file) {
  const data = new DataView(await file.slice(0, 262144).arrayBuffer()), out = {}; if (data.byteLength < 12 || data.getUint16(0) !== 0xffd8) return out;
  let p = 2; while (p + 10 < data.byteLength && data.getUint8(p) === 0xff && !(data.getUint16(p) === 0xffe1 && data.getUint32(p + 4) === 0x45786966)) p += 2 + data.getUint16(p + 2); if (p + 10 >= data.byteLength || data.getUint16(p) !== 0xffe1) return out;
  const t = p + 10, little = data.getUint16(t) === 0x4949, u16 = (at) => data.getUint16(at, little), u32 = (at) => data.getUint32(at, little), LONG = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const table = (at) => { const got = new Map(), n = u16(at); for (let k = 0; k < n; k++) { const e = at + 2 + k * 12, type = u16(e + 2), many = u32(e + 4), long = (LONG[type] ?? 1) * many; got.set(u16(e), { type, many, at: long > 4 ? t + u32(e + 8) : e + 8 }); } return got; };
  const text = (e) => { if (!e) return null; let s = ""; for (let k = 0; k < Math.min(e.many, 80); k++) { const c = data.getUint8(e.at + k); if (!c) break; s += String.fromCharCode(c); } return s.trim() || null; }, ratio = (e, k = 0) => { if (!e) return null; const a = u32(e.at + k * 8), b = u32(e.at + k * 8 + 4); return b ? a / b : null; }, round = (v, n = 1) => (v === null ? undefined : Math.round(v * n) / n);
  const main = table(t + u32(t + 4)), more = main.has(0x8769) ? table(t + u32(main.get(0x8769).at)) : new Map(), place = main.has(0x8825) ? table(t + u32(main.get(0x8825).at)) : new Map();
  const model = text(main.get(0x0110)), lens = text(more.get(0xa434)), when = /^(\d{4}):(\d\d):(\d\d) (\d\d)/.exec(text(more.get(0x9003)) ?? text(main.get(0x0132)) ?? ""), wide = more.get(0xa405), zoom = ratio(more.get(0xa404)), side = ratio(place.get(0x11));
  if (model) out.phone = model; if (lens) out.lens = lens; if (when && +when[1] > 1990) { out.day = when.slice(1, 4).join("-"); out.part = PART(+when[4]); } if (wide) out.wide = u16(wide.at); if (zoom > 1) out.zoom = round(zoom, 10); if (side !== null) out.direction = round(side) % 360;
  const degrees = (e) => (e ? ratio(e, 0) + (ratio(e, 1) ?? 0) / 60 + (ratio(e, 2) ?? 0) / 3600 : null), lat = degrees(place.get(2)), lon = degrees(place.get(4)); if (lat && lon) out.spot = [text(place.get(3)) === "W" ? -lon : lon, text(place.get(1)) === "S" ? -lat : lat]; return out;
}

// ---------------------------------------------------------------- the row of photos, wherever something can have one

export const setup = (given) => { ui = given; };
// ref: what a new one belongs to. also: other names under which this thing may have photos. again: what to draw when something changed.
export function row({ ref = NEW, also = [], label = "Add a photo", big = false, again = () => ui.render() }) {
  const { h } = ui, list = of(ref, ...also), file = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: async () => { for (const each of file.files) { try { await add(ref, each); } catch (error) { ui.say(error.message); } } again(); } });
  return h("div", { class: "shots" + (big && !list.length ? " first" : "") }, list.map((one) => h("figure", {}, h("button", { class: "look", "aria-label": "Open this photo", onclick: () => ui.open({ kind: "photo", id: one.id }) }, h("img", { src: one.url, alt: "Your photo" })), h("button", { class: "drop", "aria-label": "Remove this photo", onclick: async () => { await remove(one); again(); } }, "×"))), h("button", { class: "add-shot", onclick: () => file.click() }, h("b", {}, "+"), list.length ? "Another one" : label), file);
}

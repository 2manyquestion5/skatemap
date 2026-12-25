// A photo with what you clicked. From Wikimedia Commons and, in Groningen, Panoramax; packed here before, so nobody is asked anything while you look.
// Always with the maker, the date and the licence. A photo that is only taken close by says so. Your own photos stay on this device.
import { CITY, ROOT, toMap } from "./world.js";

const plain = (s) => String(s).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(), away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); let ui = null, asked = null; const fresh = new Map();
export const setup = (given) => { ui = given; };
const all = () => (asked ??= fetch(ROOT + "pack/photos.json").then((r) => { if (!r.ok) throw new Error("no photos"); return r.json(); }).then((list) => list.map((one) => { const [x, z] = toMap(...one.at); return { ...one, x, z, key: one.n ? plain(one.n) : null }; })).catch((error) => { asked = null; console.warn(error.message); return []; }));
const inRing = (ring, x, z) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };

// about: { names, x, z, ring, close }. close: may a photo from the street nearby be shown? Not for a home, because nobody asked who lives there.
export function find(list, { names = [], x, z, ring = null, close = true }) {
  const keys = names.filter(Boolean).map(plain).filter((k) => k.length > 2), spot = { x, z }, exact = list.filter((one) => !one.near && away(one, spot) < 160 && (one.key && keys.includes(one.key) || ring && one.b && inRing(ring, one.x, one.z))).sort((a, b) => away(a, spot) - away(b, spot)); if (exact.length) return { photo: exact[0], exact: true };
  const near = close ? list.filter((one) => one.near && away(one, spot) < 45).sort((a, b) => away(a, spot) - away(b, spot))[0] : null; return near ? { photo: near, exact: false, metres: Math.round(away(near, spot)) } : null;
}
const year = (text) => { const m = /(\d{4})-(\d\d)-(\d\d)/.exec(text ?? ""); return m ? new Date(+m[1], m[2] - 1, +m[3], 12).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : /(1[89]|20)\d\d/.exec(text ?? "")?.[0] ?? "date not known"; };

export function part(about, own = true) {
  const { h } = ui, box = h("section", { class: "photos", hidden: true }), mine = keyOf(about); let shown = false;
  const draw = async () => {
    const [list, kept] = await Promise.all([all(), own ? ownOnes(mine).catch(() => []) : []]), got = find(list, about), out = [];
    if (got) { const p = got.photo, img = h("img", { src: ROOT + "p/" + p.p + ".webp", alt: got.exact ? "Photo of " + (about.names?.find(Boolean) ?? "this place") : "Photo of the street close by", loading: "lazy", decoding: "async", onerror: () => fig.remove() }), fig = h("figure", {}, img, h("figcaption", {}, got.exact ? null : h("b", {}, "Close to here, " + got.metres + " m away. "), "Photo: " + p.by + ", " + year(p.when) + ", ", p.licurl ? h("a", { href: p.licurl.replace(/^http:/, "https:"), target: "_blank", rel: "noreferrer noopener" }, p.lic) : p.lic, ". ", h("a", { href: p.u, target: "_blank", rel: "noreferrer noopener" }, "The photo"))); out.push(fig); }
    for (const one of kept) { const url = fresh.get(one.id) ?? URL.createObjectURL(one.blob); fresh.set(one.id, url); out.push(h("figure", {}, h("img", { src: url, alt: "Your own photo" }), h("figcaption", {}, h("b", {}, "Your own photo. "), "It stays on this device. ", h("button", { class: "link", onclick: () => removeOne(one.id).then(draw) }, "Remove")))); }
    if (own) { const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => { if (!file.files[0]) return; try { await keepOne(mine, await smaller(file.files[0])); } catch { ui.say("This photo could not be kept."); } draw(); } }); out.push(file, h("button", { class: "chip in", onclick: () => file.click() }, "Add your own photo")); }
    box.replaceChildren(...out); box.hidden = !out.length; shown = true;
  }; draw().catch(console.error); return box;
}

// ---------------------------------------------------------------- your own, in a little store of this browser

const keyOf = ({ x, z }) => CITY + "/" + Math.round(x / 3) + "/" + Math.round(z / 3); let opened = null;
const base = () => (opened ??= new Promise((done, fail) => { const ask = indexedDB.open("atlas-photos", 1); ask.onupgradeneeded = () => ask.result.createObjectStore("photos", { keyPath: "id" }).createIndex("at", "at"); ask.onsuccess = () => done(ask.result); ask.onerror = () => { opened = null; fail(ask.error); }; }));
const act = async (mode, what) => { const db = await base(); return new Promise((done, fail) => { const ask = what(db.transaction("photos", mode).objectStore("photos")); ask.onsuccess = () => done(ask.result); ask.onerror = () => fail(ask.error); }); };
const ownOnes = (at) => act("readonly", (s) => s.index("at").getAll(at)), keepOne = (at, blob) => act("readwrite", (s) => s.put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at, blob, when: new Date().toISOString().slice(0, 10) })), removeOne = (id) => act("readwrite", (s) => s.delete(id));
// Smaller, and without what a camera writes in it, such as the place.
async function smaller(file) { const one = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(one.width, one.height)), page = document.createElement("canvas"); page.width = Math.round(one.width * k); page.height = Math.round(one.height * k); page.getContext("2d").drawImage(one, 0, 0, page.width, page.height); return new Promise((done, fail) => page.toBlob((blob) => (blob ? done(blob) : fail(new Error("no picture"))), "image/jpeg", 0.82)); }

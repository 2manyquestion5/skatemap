// A photo with what you clicked. From Wikimedia Commons and, in Groningen, Panoramax; packed here before, so nobody is asked anything while you look.
// Always with the maker, the date and the licence. A photo that is only taken close by says so. Your own photos are in shots.js.
import { ROOT, toMap } from "./world.js";
import * as shots from "./shots.js";

const plain = (s) => String(s).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(), away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); let ui = null, asked = null;
export const setup = (given) => { ui = given; };
const all = () => (asked ??= fetch(ROOT + "pack/photos.json").then((r) => { if (!r.ok) throw new Error("no photos"); return r.json(); }).then((list) => list.map((one) => { const [x, z] = toMap(...one.at); return { ...one, x, z, key: one.n ? plain(one.n) : null }; })).catch((error) => { asked = null; console.warn(error.message); return []; }));
const inRing = (ring, x, z) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };

// about: { names, x, z, ring, close }. close: may a photo from the street nearby be shown? Not for a home, because nobody asked who lives there.
export function find(list, { names = [], x, z, ring = null, close = true }) {
  const keys = names.filter(Boolean).map(plain).filter((k) => k.length > 2), spot = { x, z }, exact = list.filter((one) => !one.near && away(one, spot) < (one.story ? 1500 : 160) && (one.key && keys.includes(one.key) || ring && one.b && inRing(ring, one.x, one.z))).sort((a, b) => away(a, spot) - away(b, spot)); if (exact.length) return { photo: exact[0], exact: true };
  const near = close ? list.filter((one) => one.near && away(one, spot) < 45).sort((a, b) => away(a, spot) - away(b, spot))[0] : null; return near ? { photo: near, exact: false, metres: Math.round(away(near, spot)) } : null;
}
const year = (text) => { const m = /(\d{4})-(\d\d)-(\d\d)/.exec(text ?? ""); return m ? new Date(+m[1], m[2] - 1, +m[3], 12).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : /(1[89]|20)\d\d/.exec(text ?? "")?.[0] ?? "date not known"; };

// own: true shows the button for your own photo, "top" only the ones you have. The button is then in add(), further down.
export const add = (about) => { const ref = about.ref ?? shots.placeRef(about), also = [shots.placeRef(about)]; return shots.of(ref, ...also).length ? null : shots.row({ ref, also, label: "Add your photo" }); };
export function part(about, own = true) {
  const { h } = ui, box = h("section", { class: "photos", hidden: true }), ref = about.ref ?? shots.placeRef(about);
  const draw = async () => {
    const list = await all(), got = find(list, about), out = [];
    if (got) { const p = got.photo, img = h("img", { src: ROOT + "p/" + p.p + ".webp", alt: got.exact ? "Photo of " + (about.names?.find(Boolean) ?? "this place") : "Photo of the street close by", loading: "lazy", decoding: "async", onerror: () => fig.remove() }), fig = h("figure", {}, img, h("figcaption", {}, got.exact ? null : h("b", {}, "Close to here, " + got.metres + " m away. "), "Photo: " + p.by + ", " + year(p.when) + ", ", p.licurl ? h("a", { href: p.licurl.replace(/^http:/, "https:"), target: "_blank", rel: "noreferrer noopener" }, p.lic) : p.lic, ". ", h("a", { href: p.u, target: "_blank", rel: "noreferrer noopener" }, "The photo"))); out.push(fig); }
    // Your own ones belong to the thing itself. They stay on this device until you share them.
    if (own === true || own === "top" && shots.of(ref, shots.placeRef(about)).length) out.push(shots.row({ ref, also: [shots.placeRef(about)], label: "Add your photo", again: own === "top" ? undefined : draw }));
    box.replaceChildren(...out); box.hidden = !out.length;
  }; draw().catch(console.error); return box;
}

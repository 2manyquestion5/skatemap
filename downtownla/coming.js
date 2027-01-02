// What is coming and what was here: the papers behind a building site, an empty lot or a building that is gone. A story of the city, for everybody.
// From pack/coming.json (make/coming.py), out of the register of buildings. Only Groningen has one that we know of. The day is always that of the paper.
import { CITY, ROOT, lines } from "./world.js";
import * as clock from "./clock.js";

export const has = CITY === "groningen";
const COLOUR = { build: "#f08a00", permit: "#2a2cff", renew: "#a0459c", leave: "#e5432f", gone: "#6d6458" }, WORD = { build: "Being built", permit: "Permit to build", renew: "Being renovated", leave: "May be torn down", gone: "Torn down" };
const LAYERS = { coming: ["Coming", ["build", "permit", "renew", "leave"]], gone: ["Gone", ["gone"]] };
export let list = [], made = ""; export const on = { coming: false, gone: false }; let ui = null;
const within = (ring, x, z) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };
// Everything known about one spot, the newest first. In a year of the past there is nothing to come.
export const at = (x, z) => (clock.yearShown() !== null ? [] : list.filter((one) => x >= one.box[0] && z >= one.box[1] && x <= one.box[2] && z <= one.box[3] && within(one.rings[0], x, z) && !one.rings.slice(1).some((ring) => within(ring, x, z))));
export const isShown = (one) => on[one.k === "gone" ? "gone" : "coming"];
const day = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), old = (one) => (Date.now() - Date.parse(one.d)) / 31557600000, homes = (one) => (one.u === "home" && one.h > 0 ? (one.h === 1 ? "one home" : one.h + " homes") : null), a = (word) => (/^[aeiou]/i.test(word) ? "an " : "a ") + word;
const KIND = { shop: "shop", office: "office", meeting: "place to meet", school: "school", health: "building for health care", industry: "workshop or industry building", hotel: "hotel", sport: "building for sport" };
function tells(one) {
  const thing = homes(one) ? (one.h === 1 ? "a home" : "a building with " + homes(one)) : KIND[one.u] ? a(KIND[one.u]) : "a building", late = old(one) > 3 ? " That paper is " + Math.floor(old(one)) + " years old, so it may never happen." : "";
  return { build: upper(thing) + " is being built here. The last paper about it is from " + day(one.d) + "." + (old(one) > 3 ? " That is " + Math.floor(old(one)) + " years ago, so it may be finished by now." : ""), permit: upper(thing) + " may come here. There is a permit, with a paper from " + day(one.d) + "." + late,
    renew: "This building is being renovated. The last paper about it is from " + day(one.d) + "." + (old(one) > 3 ? " It may be finished by now." : ""), leave: "There is a permit to tear this building down, with a paper from " + day(one.d) + "." + late,
    gone: (KIND[one.u] || homes(one) ? upper(thing) : "A building") + (one.y ? " from " + one.y : "") + " stood here. It was gone by about " + one.d.slice(0, 4) + "." }[one.k];
}
const upper = (s) => s[0].toUpperCase() + s.slice(1);
// The story of a spot, for the page of a street, of a building and of an empty lot. "built": the year of the building that stands there now.
export function part(x, z) {
  const all = at(x, z); if (!all.length) return null; const { h, from } = ui; lines("coming-one", all.map((one) => [...one.rings[0], one.rings[0][0]]), COLOUR[all[0].k], 2.4, 0.7);
  return h("section", { class: "coming" }, h("h2", {}, all[0].k === "gone" ? "What was here" : "What is coming"), all.slice(0, 4).map((one) => h("p", {}, h("i", { style: "background:" + COLOUR[one.k] }), h("span", {}, tells(one)))), h("p", { class: "soft" }, all.some((one) => one.k === "gone") ? "The day is that of the paper, not of the work. Of what is gone we only know the outline, not how it looked." : "The day is that of the paper, not of the work."), from("bag"));
}
export const forget = () => lines("coming-one", null);
export function show(which, yes) { on[which] = yes; ui.keep("show-" + which, yes); draw(which); }
function draw(which) { for (const kind of LAYERS[which][1]) lines("coming-" + kind, on[which] ? list.filter((one) => one.k === kind).flatMap((one) => one.rings.map((ring) => [...ring, ring[0]])) : null, COLOUR[kind], kind === "gone" ? 1.6 : 2.4, 0.6); }
export const layers = () => (list.length ? Object.entries(LAYERS).map(([id, [name]]) => [name, on[id], () => show(id, !on[id])]) : []);
export const legend = () => { const { h, from } = ui, kinds = Object.entries(LAYERS).filter(([id]) => on[id]).flatMap(([, [, all]]) => all); return kinds.length ? h("div", {}, h("div", { class: "legend" }, kinds.map((kind) => h("span", {}, h("i", { style: "background:" + COLOUR[kind] }), WORD[kind]))), h("p", { class: "soft" }, "From the register of buildings, copied on " + day(made) + ". Tap an outline for its story."), from("bag")) : null; };
// The larger ones, for the list under Stories.
let big = null; export const places = () => (big ??= list.filter((one) => one.k !== "gone" && (one.h >= 8 || one.m >= 900)).map((one) => ({ x: one.x, z: one.z, lot: true, name: (homes(one) ? upper(homes(one)) : one.u && KIND[one.u] ? upper(KIND[one.u]) : "Building") + ", " + ui.near(one.x, one.z).replace(/^(Near|In) /, (word) => word.toLowerCase()), what: WORD[one.k] + ", paper of " + one.d.slice(0, 4), says: WORD[one.k] })));
export async function setup(given) {
  ui = given; const { h, PAGES } = ui;
  PAGES.lot = ({ x, z }) => { const [one] = at(x, z); if (!one) return [h("p", {}, "We know nothing about this spot at the time you look at.")]; const name = ui.near(x, z); return [h("div", {}, h("h1", {}, WORD[one.k]), h("p", { class: "soft" }, name + ", " + one.m.toLocaleString("en-GB") + " m² on the ground")), part(x, z), ui.go({ x, z, name: WORD[one.k].toLowerCase() + ", " + name }), ui.hoodLine(x, z)]; };
  if (!has) return;
  try {
    const got = await (await fetch(ROOT + "pack/coming.json")).json(); made = got.made;
    list = got.list.map((one) => { const rings = one.g.map((flat) => { const out = []; let x = 0, z = 0; for (let k = 0; k < flat.length; k += 2) { x += flat[k]; z += flat[k + 1]; out.push([x / 2, z / 2]); } return out; }), xs = rings[0].map((p) => p[0]), zs = rings[0].map((p) => p[1]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], inside = middle(rings[0], box); return { ...one, rings, box, x: inside[0], z: inside[1] }; });
    for (const which of Object.keys(LAYERS)) if (ui.kept("show-" + which, false)) { on[which] = true; draw(which); } ui.changed();
  } catch (error) { console.warn("coming:", error.message); }
}
// A spot that is really inside, also when the shape is a corner.
function middle(ring, [a, b, c, d]) { const mean = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]; if (within(ring, ...mean)) return mean; let best = ring[0], most = -1; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const p = [a + ((c - a) * i) / 12, b + ((d - b) * j) / 12]; if (!within(ring, ...p)) continue; const off = Math.min(...ring.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))); if (off > most) { most = off; best = p; } } return best; }

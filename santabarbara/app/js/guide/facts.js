// What is known about a place, what is not, and what you add: answers, a note and photos.
// Everything you add stays in this browser. Photos are made smaller, which also drops where and when they were taken.

import * as store from "../store.js";

const YES = ["Yes", "No"];
// key: [question, answers]
const ASK = {
  ground: ["Ground", ["Smooth", "OK", "Rough"]], stoppers: ["Skate stoppers", ["None", "Some", "Everywhere"]], people: ["People around", ["Quiet", "Some", "Busy"]], kicked: ["Do they send you away?", ["Never", "Sometimes", "Always"]], light: ["Light at night", YES], level: ["Good for", ["Beginners", "Everybody", "Advanced"]],
  landing: ["Landing", ["Smooth", "OK", "Rough"]], rail: ["Rail", YES], steps: ["Steps", ["2", "3", "4", "5", "6", "7", "8", "9", "10+"]],
  free: ["Free", YES], who: ["For everybody", ["Everybody", "Customers", "Ask first"]], clean: ["Clean", ["Clean", "OK", "Dirty"]], wheelchair: ["Wheelchair", YES], baby: ["Baby changing table", YES], hours: ["Open", ["Always", "Daytime", "Shop hours"]],
  works: ["Works", YES], bottle: ["Bottle fits", YES], year: ["In winter too", YES],
  shade: ["Shade", YES], dry: ["Dry in the rain", YES], back: ["Back to lean on", YES], view: ["Nice view", YES], wind: ["Out of the wind", YES], music: ["Room for music", YES],
  boards: ["Boards welcome inside", YES], toilet: ["Toilet", YES], socket: ["Place to charge", YES], terrace: ["Seats outside", YES], price: ["Price", ["Cheap", "Normal", "Pricey"]], tapwater: ["Free tap water", YES], gear: ["Sells skate gear", YES],
  seats: ["Places to sit", YES], water: ["Water tap", YES], dogs: ["Dogs", ["Many", "Few"]],
};
const SKATE = ["ground", "stoppers", "people", "kicked", "light", "level"];
const SETS = { ledge: SKATE, bench: SKATE, own: SKATE, stairs: ["steps", "rail", "landing", ...SKATE.slice(1)], hill: ["ground", "people", "light", "level"], smooth: ["ground", "people", "light", "level"], park: ["ground", "people", "light", "level", "toilet", "water"], cover: ["dry", "ground", "seats", "people", "kicked", "light"],
  toilet: ["free", "who", "hours", "clean", "wheelchair", "baby"], water: ["works", "free", "bottle", "year"], table: ["shade", "dry", "people", "view", "light"], seat: ["back", "shade", "dry", "view", "light"], hangplace: ["dry", "seats", "music", "people", "light"], game: ["works", "people", "light"], book: ["works", "dry"], inside: ["free", "toilet", "socket", "tapwater"], repair: ["works"], hangout: ["dry", "wind", "music", "people", "light", "view"],
  eat: ["price", "terrace", "toilet", "tapwater", "socket", "boards"], shop: ["gear", "boards", "toilet"], other: ["works"], green: ["seats", "shade", "toilet", "water", "light", "dogs"] };

const yes = (v) => (v === undefined ? undefined : v === "no" ? "No" : "Yes");
// What the map data already says, in the same words.
export function fromMap(kind, one) {
  const t = one.t && typeof one.t === "object" ? one.t : {}, says = {};
  if (kind === "toilet" || kind === "water") { says.free = t.fee === undefined ? undefined : t.fee === "no" ? "Yes" : "No" + (t.charge ? ", " + t.charge : ""); says.who = { yes: "Everybody", customers: "Customers", permissive: "Everybody" }[t.access]; says.hours = t.opening_hours === "24/7" ? "Always" : t.opening_hours; says.wheelchair = yes(t.wheelchair); says.baby = yes(t.changing_table); says.bottle = yes(t.bottle); says.year = t.seasonal === undefined ? undefined : t.seasonal === "no" ? "Yes" : "No"; }
  if (["seat", "table", "hangplace"].includes(kind)) { says.back = yes(t.backrest); says.dry = yes(t.covered); says.light = yes(t.lit); }
  if (kind === "stairs") { says.steps = (one.sure ? "" : "About ") + one.steps; says.rail = one.rail === 1 ? "Yes" : one.rail === 0 ? "No" : undefined; }
  if (kind === "eat" || kind === "shop") says.terrace = kind === "eat" ? yes(one.terrace) : undefined;
  return says;
}

// ---------------------------------------------------------------- your answers

await store.ready();
const mine = store.read("facts", {});
const save = () => store.keep("facts", mine);
export const added = (ref) => mine[ref] ?? {};
export const count = () => Object.keys(mine).length;
export function set(ref, key, value, about) { const one = (mine[ref] ??= {}); if (value === null || value === "") delete one[key]; else one[key] = value; Object.assign(one, { at: about.at, name: about.name, date: new Date().toISOString().slice(0, 10) }); if (!Object.keys(one).some((k) => !["at", "name", "date"].includes(k))) delete mine[ref]; save(); }
export function rows(ref, kind, one) {
  const said = added(ref), pal = friend(ref), map = fromMap(kind, one);
  return (SETS[kind] ?? []).map((key) => ({ key, label: ASK[key][0], answers: ASK[key][1], value: said[key] ?? pal[key] ?? map[key] ?? null, from: said[key] !== undefined ? "you" : pal[key] !== undefined ? "friend" : map[key] !== undefined ? "map" : null }));
}
// What friends added, from lists you opened. Your own answer always wins, and only answers that exist here are kept.
const friends = new Map(store.read("friends", []));
export const friend = (ref) => friends.get(ref) ?? {};
export function take(features) {
  let n = 0;
  for (const { properties: p } of features) {
    if (typeof p?.ref !== "string" || p.ref.length > 200) continue;
    const good = {}; for (const [key, v] of Object.entries(p.facts ?? {})) if (Object.hasOwn(ASK, key) && ASK[key][1].includes(v)) good[key] = v;
    if (typeof p.note === "string" && p.note) good.note = p.note.slice(0, 600); if (p.gone === true) good.gone = true;
    if (Object.keys(good).length) { friends.set(p.ref, { ...friend(p.ref), ...good }); n++; }
  }
  store.keep("friends", [...friends]); return n;
}
export const isGone = (ref) => mine[ref]?.gone === true;
export const inWords = (ref) => Object.entries(added(ref)).filter(([key]) => Object.hasOwn(ASK, key)).map(([key, v]) => ASK[key][0] + ": " + v).join(". ");
// For a list that you share: what you added about places that are on everybody's map. Secret places stay out.
export const shared = (secret) => Object.entries(mine).filter(([ref, one]) => one.at && !secret.has(ref)).map(([ref, { at, name, gone, note, date, ...rest }]) => ({ type: "Feature", properties: { name, note: note ?? "", facts: Object.fromEntries(Object.entries(rest).filter(([key]) => ASK[key])), ref, date, ...(gone ? { gone: true } : {}) }, geometry: { type: "Point", coordinates: at } }));

// ---------------------------------------------------------------- your photos

const shown = new Map();     // place -> [{ id, url, date }]
const put = ({ id, ref, date, blob }) => shown.set(ref, [...(shown.get(ref) ?? []), { id, date, url: URL.createObjectURL(blob) }]);
export const ready = store.all("photos").then((all) => all.sort((a, b) => a.added - b.added).forEach(put)).catch(console.warn);
export const photos = (ref) => shown.get(ref) ?? [];
export const photoCount = () => [...shown.values()].reduce((s, list) => s + list.length, 0);
export async function addPhoto(ref, file) {
  let image; try { image = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error(file.name + " can’t be read here. Use a JPG or PNG."); }
  const small = Math.min(1, 1600 / Math.max(image.width, image.height)), canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * small); canvas.height = Math.round(image.height * small); canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
  const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85)), one = { id: crypto.randomUUID(), ref, blob, added: Date.now(), date: new Date().toISOString().slice(0, 10) };
  try { await store.save("photos", one); } catch { throw new Error("There is no room left for photos in this browser."); }
  put(one);
}
export async function removePhoto(ref, id) { await store.remove("photos", id); const gone = photos(ref).find((one) => one.id === id); if (gone) URL.revokeObjectURL(gone.url); shown.set(ref, photos(ref).filter((one) => one.id !== id)); }

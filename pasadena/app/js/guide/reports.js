// Stands in for js/guide/reports.js of the older skate app, and keeps the same list in the same place, so every report from before stays readable.
// What you notice in the city and that is not a correction of the map: loose bricks, glass, something missing. One tap saves the place; the rest you fill in
// right there, or later, or never. It belongs to a thing when you say which one. It stays in this browser until you share it (sharing.js).
import { network, drawn, point } from "./city.js";
import * as store from "../store.js";
import * as shots from "../../../shots.js";

let h = null; export const setup = (given) => { h = given.h; };
export const PROBLEM = { loose: "Loose bricks", hole: "Hole", glass: "Glass", blocked: "Blocked", crossing: "Dangerous crossing", broken: "Broken", other: "Something else" };
// "map" and "great" come from before: now a mistake is fixed on the thing itself, and a great spot is a spot of your own.
export const WHAT = { ...PROBLEM, new: "New paving", changed: "Something changed", missing: "Missing on the map", note: "Note", great: "Great spot", map: "Wrong on the map" };
export const MISSING = { bench: "A bench", toilet: "A toilet", water: "Drinking water", shop: "A shop or café", path: "A path", stairs: "Stairs", building: "A building", tree: "A tree", other: "Something else" };
export const BAD = { 1: "A bit", 2: "Bad", 3: "Dangerous" };
// The words of the harvester (harvester/words.py), so that nothing has to be translated later.
export const GROUND = { asphalt: "Asphalt", concrete: "Concrete", bricks: "Bricks", concrete_blocks: "Blocks", tiles: "Tiles", cobbles: "Cobbles", unpaved: "Loose" };
const COLOUR = { red: "Red", yellow: "Yellow", brown: "Brown", grey: "Grey", dark: "Dark" }, LAID = { herringbone: "Herringbone", rows: "Rows", mixed: "Mixed" }, STONES = ["bricks", "concrete_blocks", "tiles"];

export const list = (await store.all("reports")).sort((a, b) => a.made - b.made);
// One place can have several pavings: bricks with a gutter of old stones. Earlier reports had room for one.
for (const one of list) one.grounds ??= one.ground ? [{ id: "first", ground: one.ground, colour: one.colour, laid: one.laid }] : [];
export const refOf = (one, part) => "report/" + one.id + (part ? "/" + part.id : ""), photosOf = (one) => shots.of(refOf(one), ...one.grounds.map((part) => refOf(one, part)));
export const isBare = (one) => !one.what && !one.grounds.length && !one.note && !photosOf(one).length;
export const name = (one) => (one.what === "missing" && MISSING[one.missing] && one.missing !== "other" ? MISSING[one.missing] + " is missing" : WHAT[one.what] ?? (one.grounds.length ? one.grounds.map((part, n) => (n ? GROUND[part.ground].toLowerCase() : GROUND[part.ground])).join(" and ") + " here" : "Flag"));
export const when = (one) => new Date(one.made).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + new Date(one.made).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
export const paint = () => drawn("reports", list.map((one, n) => point(one.at, { n })));
export const save = (one) => store.save("reports", one).catch((error) => store.trouble.tell(error));

// at, place (in words), thing: { to, name } when it is about something on the map, sort: "problem" | "missing" | "note" when you said so already.
// And for a ride: ride, accuracy in metres, late: seconds since the last GPS position.
export function create({ at, place, thing = null, sort = null, ride = null, accuracy = null, late = 0 }) {
  const one = { id: crypto.randomUUID(), made: Date.now(), at, place, street: network.name(network.nearest(at, 30)?.street ?? -1) ?? null, ride, accuracy, late, what: { missing: "missing", note: "note" }[sort] ?? null, sort, thing, bad: null, grounds: [], note: "" };
  list.push(one); save(one); paint(); return one;
}
export async function remove(one) { for (const photo of photosOf(one)) await shots.remove(photo); await store.remove("reports", one.id); list.splice(list.indexOf(one), 1); paint(); }

// Everything you can say, the photo first. Nothing has to be filled in, and every tap is saved at once.
export function form(one, again) {
  const keep = () => { one.edited = Date.now(); save(one); again(); }, set = (key, value) => { one[key] = one[key] === value ? null : value; keep(); };
  const pick = (label, words, now, tap) => h("section", {}, h("h2", {}, label), h("div", { class: "chips", role: "group", "aria-label": label }, Object.entries(words).map(([id, word]) => h("button", { class: "chip", "aria-pressed": String(String(now) === id), onclick: () => tap(id) }, word))));
  const ground = (part) => { const has = shots.of(refOf(one, part)).length; return h("div", { class: "ground" }, h("header", {}, h("b", {}, GROUND[part.ground]), h("button", { class: "off", "aria-label": "Take away " + GROUND[part.ground].toLowerCase(), onclick: async () => { for (const photo of shots.of(refOf(one, part))) await shots.remove(photo); one.grounds.splice(one.grounds.indexOf(part), 1); keep(); } }, "×")),
    STONES.includes(part.ground) ? [pick("Which color?", COLOUR, part.colour, (id) => { part.colour = part.colour === id ? null : id; keep(); }), pick("How is it laid?", LAID, part.laid, (id) => { part.laid = part.laid === id ? null : id; keep(); })] : null,
    shots.row({ ref: refOf(one, part), label: "Photo straight down", again }), has ? null : h("p", { class: "soft" }, "One photo straight down shows the single stones best.")); };
  // Without a sort it was one tap, for instance while riding. Then everything fits.
  const { sort } = one, choices = sort === "problem" ? { ...PROBLEM, new: WHAT.new, changed: WHAT.changed } : { ...PROBLEM, new: WHAT.new, changed: WHAT.changed, missing: WHAT.missing, ...(["great", "map"].includes(one.what) ? { [one.what]: WHAT[one.what] } : {}) }, street = !["missing", "note"].includes(one.what), left = Object.fromEntries(Object.entries(GROUND).filter(([id]) => !one.grounds.some((part) => part.ground === id)));
  const note = h("textarea", { placeholder: sort === "note" ? "What did you see?" : "Anything to add? Your own words are fine.", "aria-label": "Your own words", maxlength: 600, oninput: () => { one.note = note.value; one.edited = Date.now(); save(one); } }); note.value = one.note;
  return [shots.row({ ref: refOf(one), label: "Add a photo", again }), ["missing", "note"].includes(sort) ? null : pick("What is it?", choices, one.what, (id) => set("what", id)), one.what === "missing" ? pick("What is missing?", MISSING, one.missing, (id) => set("missing", id)) : null, PROBLEM[one.what] ? pick("How bad?", BAD, one.bad, (id) => set("bad", +id)) : null, note,
    street ? h("details", { open: one.grounds.length > 0 }, h("summary", {}, "The ground here"), h("div", {}, one.grounds.map(ground), pick(one.grounds.length ? "Another paving here too?" : "What is it made of?", left, null, (id) => { one.grounds.push({ id: crypto.randomUUID().slice(0, 8), ground: id, colour: null, laid: null }); keep(); }))) : null].filter(Boolean);
}
export const inWords = (part) => GROUND[part.ground] + [COLOUR[part.colour]?.toLowerCase(), LAID[part.laid]?.toLowerCase()].filter(Boolean).map((word) => ", " + word).join("");

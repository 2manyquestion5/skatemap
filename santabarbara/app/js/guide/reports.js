// What you notice on the street: loose bricks, glass, a great spot. One tap saves the place; the rest you fill in
// right there, or later, or never. It stays in this browser until you share it. The workshop reads the shared file
// (see "What the app and the workshop give each other" in the README).

import { network, drawn, point } from "./city.js";
import * as lore from "./facts.js";
import * as store from "../store.js";
import { closeSheet, isOpen, openSheet } from "./sheet.js";
import { share } from "../ideas.js";
import { SIGNS } from "../drawings.js";
import { fill, make, say } from "../page.js";

export const WHAT = { loose: "Loose bricks", hole: "Hole", glass: "Glass", blocked: "Blocked", crossing: "Dangerous crossing", great: "Great spot", map: "Wrong on the map", other: "Something else" };
const BAD = { 1: "A bit", 2: "Bad", 3: "Dangerous" };
// The words of the harvester (harvester/words.py), so that nothing has to be translated later.
const GROUND = { asphalt: "Asphalt", concrete: "Concrete", bricks: "Bricks", concrete_blocks: "Blocks", tiles: "Tiles", cobbles: "Cobbles", unpaved: "Loose" };
const COLOUR = { red: "Red", yellow: "Yellow", brown: "Brown", grey: "Grey", dark: "Dark" };
const LAID = { herringbone: "Herringbone", rows: "Rows", mixed: "Mixed" };
const STONES = ["bricks", "concrete_blocks", "tiles"];
const LEAVE = 12000, STAY = 90000;             // ms before the screen closes by itself: untouched, and after you touched it

export const list = (await store.all("reports")).sort((a, b) => a.made - b.made);
const refOf = (one) => "report/" + one.id;
export const isBare = (one) => !one.what && !one.ground && !one.note && !lore.photos(refOf(one)).length;
export const name = (one) => WHAT[one.what] ?? (one.ground ? GROUND[one.ground] + " here" : "Flag");
export const when = (one) => new Date(one.made).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + new Date(one.made).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
export const paint = () => drawn("reports", list.map((one, n) => point(one.at, { n })));
const save = (one) => store.save("reports", one).catch((error) => store.trouble.tell(error));

// at, place (in words), and for a ride: ride, accuracy in metres, late: seconds since the last GPS position
export function create({ at, place, ride = null, accuracy = null, late = 0 }) {
  const one = { id: crypto.randomUUID(), made: Date.now(), at, place, street: network.name(network.nearest(at, 30)?.street ?? -1) ?? null, ride, accuracy, late, what: null, bad: null, ground: null, colour: null, laid: null, note: "" };
  list.push(one); save(one); paint(); return one;
}
export async function remove(one) {
  for (const { id } of [...lore.photos(refOf(one))]) await lore.removePhoto(refOf(one), id);
  await store.remove("reports", one.id); list.splice(list.indexOf(one), 1); paint();
}

// Everything you can say. Nothing has to be filled in, and every tap is saved at once.
export function form(one, again) {
  const set = (key, value) => { one[key] = one[key] === value ? null : value; if (!STONES.includes(one.ground)) one.colour = one.laid = null; one.edited = Date.now(); save(one); again(); };
  const pick = (label, key, words) => make("div", { class: "ask" }, make("span", {}, label), make("div", { class: "chips", role: "group", "aria-label": label }, Object.entries(words).map(([id, word]) => { const value = key === "bad" ? +id : id; return make("button", { "aria-pressed": String(one[key] === value), onclick: () => set(key, value) }, word); })));
  const ref = refOf(one), file = make("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: async () => { for (const each of file.files) { try { await lore.addPhoto(ref, each); } catch (error) { say(error.message, 8); } } again(); } });
  const note = make("textarea", { placeholder: "Anything to add?", "aria-label": "Note", maxlength: 600, oninput: () => { one.note = note.value; one.edited = Date.now(); save(one); } }); note.value = one.note;
  return [pick("What is it?", "what", WHAT), one.what && !["great", "map"].includes(one.what) && pick("How bad?", "bad", BAD),
    make("div", { class: "shots" }, lore.photos(ref).map((shot) => make("figure", {}, make("img", { src: shot.url, alt: "Your photo" }), make("button", { "aria-label": "Remove this photo", onclick: async () => { await lore.removePhoto(ref, shot.id); again(); } }, "×"))),
      make("button", { class: "add-shot", onclick: () => file.click() }, make("b", {}, "+"), "Photo"), file),
    pick("What is the ground?", "ground", GROUND), STONES.includes(one.ground) && [pick("Which color?", "colour", COLOUR), pick("How is it laid?", "laid", LAID)], note].flat().filter(Boolean);
}

// While you ride: saved already. Leave it alone and it goes away; touch it and it waits for you.
export function flag(about) {
  const one = create(about), box = make("div", { class: "report" }); let timer = 0;
  const shut = () => { if (box.isConnected && isOpen()) closeSheet(); };
  const wait = (ms) => { clearTimeout(timer); timer = setTimeout(shut, ms); };
  const draw = () => fill(box, make("header", {}, make("h1", {}, "Flag saved"), make("button", { class: "round", "aria-label": "Close", onclick: shut }, SIGNS.close())),
    make("p", { class: "quiet" }, "That is enough. Got time? Say what you see."), form(one, draw),
    make("div", { class: "row" }, make("button", { class: "main", onclick: shut }, "Ride on"), make("button", { onclick: () => remove(one).then(shut).catch(store.trouble.tell) }, "Take it back")));
  for (const what of ["pointerdown", "input", "scroll"]) box.addEventListener(what, () => wait(STAY));
  draw(); openSheet((sheet) => fill(sheet, box)); wait(LEAVE);
}

// ---------------------------------------------------------------- sharing

// Made before you tap, because a phone only opens its share menu right after a tap.
export async function pack() {
  const all = await store.all("photos");
  return Promise.all(list.map(async ({ id, made, at, place, street, accuracy, late, what, bad, ground, colour, laid, note }) => ({ id, date: new Date(made).toISOString().slice(0, 10), at, place, street, accuracy, late, what, bad, ground, colour, laid, note,
    photos: await Promise.all(all.filter((photo) => photo.ref === "report/" + id).map((photo) => store.asText(photo.blob))) })));
}
export const send = (packed) => share({ ideas: [], reports: packed }, "skatemap-reports.txt");

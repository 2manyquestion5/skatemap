// Stories: small dots on the map that grow when you come close. And the voice, which tells directions first and stories after that.
// Where you are is only compared with the stories here in this page. It is never saved and never sent, so only voices that live on the device itself may speak.

import { sound } from "./pictures.js";
import { CITY, NL, ROOT, toMap, squareAt, height } from "./world.js";
import { network } from "./app/js/guide/city.js";

const plain = (s) => String(s).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(), $ = (id) => document.getElementById(id);
export const COLOUR = "#00917c", ICON = "M4 5.500C6.500 4 9.500 4 12 6c2.500-2 5.500-2 8-.500V18c-2.500-1.500-5.500-1.500-8 .500C9.500 16.500 6.500 16.500 4 18zM12 6v12.500";
export const SUBJECTS = { old: "Old buildings", city: "The city", skate: "Skating", music: "Music", mural: "Murals" };
export let list = []; let ui = null, heard = new Set(), shown = true;
export const byId = (id) => list.find((one) => one.id === id), isOn = () => shown, wasHeard = (one) => heard.has(one.id);
export const show = (yes) => { shown = yes; ui.keep("stories", yes); ui.changed(); };
const hear = (one) => { if (heard.has(one.id)) return; heard.add(one.id); ui.keep("heard-" + CITY, [...heard]); ui.changed(); };
const reachOf = (one) => one.reach ?? 55, off = (one, x, z) => Math.hypot(one.x - x, one.z - z);

export async function setup(given) {
  ui = given; heard = new Set(ui.kept("heard-" + CITY, [])); shown = ui.kept("stories", true); mode = MODES.includes(ui.kept("sound", "off")) ? ui.kept("sound", "off") : "off"; Object.assign(ui.PAGES, { story }); $("sound").onclick = () => setMode(MODES[(MODES.indexOf(mode) + 1) % 3]); look(); synth?.getVoices();
  try { const got = await (await fetch("stories/" + CITY + ".json")).json(); list = got.map((one) => { const [x, z] = toMap(...one.at); return { ...one, x, z, name: one.n, story: true }; }).filter((one) => squareAt(one.x, one.z)); tourOf = null; ui.changed(true); } catch (error) { console.error(error); }
}

// ================================================================ the page of a story, and the way to it from a place

// What a story is about is written down in stories/<city>.json as "on": one building, place, park, water, street, bridge, neighborhood, tree or thing on the map.
// Every link was looked up once, and tests/atlas3_stories.py checks them again. A story that is not sure has no "on" and stays on its own spot.
const holds = (ring, x, z) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };
const FITS = { house: (on, { ring }) => !!on.house && holds(ring, ...toMap(...on.house)), place: (on, { o }) => !!on.places?.includes(o), park: (on, { o }) => !!on.park && on.park === o, water: (on, { holds: inIt }) => !!on.water && inIt(...toMap(...on.water)), hood: (on, { name }) => !!on.hood && on.hood === name,
  street: (on, { name, deck }) => !!on.street && on.street === name || !!on.bridge && on.bridge === deck, spot: (on) => !!on.spot, tree: (on, { x, z }) => !!on.tree && ((p) => Math.hypot(p[0] - x, p[1] - z) < 8)(toMap(...on.tree)), find: (on, { name }) => !!on.find && on.find === name };
const REACH = { spot: 60, find: 60, street: 900 };
export const on = (kind, thing) => list.filter((one) => one.on && (!REACH[kind] || off(one, thing.x, thing.z) < REACH[kind]) && FITS[kind](one.on, thing));
// The story that gives a building its name, when the map has none: not one about what was there, or about something in it.
export const lead = (some) => some.find((one) => !one.gone && !one.was && !one.on?.part) ?? null;

const LONG = 420, sentences = (text) => text.split(/(?<=[.!?]) (?=[A-Z0-9“"])/);
// Whole sentences, and Read more only when it is long.
function words(one) { const { h } = ui; if (one.tell.length <= LONG) return h("p", { class: "telling" }, one.tell); const all = sentences(one.tell); let k = 1; while (k < all.length && all.slice(0, k + 1).join(" ").length < 300) k++; return h("div", {}, h("p", { class: "telling" }, all.slice(0, k).join(" ")), h("details", {}, h("summary", {}, "Read more"), h("div", {}, h("p", { class: "telling" }, all.slice(k).join(" "))))); }
const listen = (one) => ui.h("button", { class: "quiet", onclick: () => { if (telling === one) hush(); else listenTo(one); } }, telling === one ? "Stop" : "Listen");
// The stories on the page of the thing itself. title: what that page is called, so that the name is not there twice.
export const told = (some, title = null) => some.map((one) => { const { h } = ui; hear(one); const same = !!title && bare(plain(one.n)) === bare(plain(title)), past = one.gone || one.was; return h("section", { class: "tale" }, past ? h("h2", {}, "What was here" + (same ? "" : ": " + one.n)) : h("h2", {}, same ? one.what : one.n), past || !same ? h("p", { class: "soft" }, one.what) : null, words(one), h("div", { class: "row" }, listen(one))); });
export const sources = (some) => some.map((one) => { const { h } = ui, day = new Date(one.read + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); return h("details", { class: "source" }, h("summary", {}, "How do we know this?"), h("div", {}, h("p", {}, some.length > 1 ? one.n + ": we read it here: " : "We read it here: ", h("a", { href: one.src.url, target: "_blank", rel: "noreferrer noopener" }, one.src.by), "."), h("blockquote", { lang: NL && /Dutch/.test(one.src.by) ? "nl" : "en" }, "“" + one.quote + "”"), h("p", { class: "soft" }, "Read on " + day + " and told in our own words." + (/Wikipedia/.test(one.src.by) ? " Text of Wikipedia: CC BY-SA 4.0." : "")))); });

// The dot opens the page of the thing itself. A building can still be on its way when you come from far, so until then it is only the story.
let waits = 0; function story({ id }) {
  const one = byId(id); if (!one) return [ui.h("p", {}, "Still loading.")]; const thing = ui.thing(one); if (thing) return ui.PAGES[thing.kind](thing);
  if (thing === undefined) { clearInterval(waits); const mine = ui.page(); let n = 0; waits = setInterval(() => { if (ui.page() !== mine || ++n > 50) return clearInterval(waits); if (ui.thing(one)) { clearInterval(waits); ui.render(); } }, 200); }
  return alone(one);
}
// A statue, a painting on a wall, something that is gone: the dot is the place.
function alone(one) {
  const { h } = ui, { x, z } = one;
  return [h("div", {}, h("h1", {}, one.n), h("p", { class: "soft" }, one.what)), one.about ? h("p", { class: "soft note" }, "The exact spot is not known. The dot is somewhere in this part of the city.") : null, ui.photo({ names: [one.n, ...(one.names ?? [])], x, z, close: false }),
    h("section", { class: "tale" }, one.gone || one.was ? h("h2", {}, "What was here") : null, words(one), h("div", { class: "row" }, listen(one))), one.gone && !one.about ? h("button", { class: "chip in", onclick: () => ui.there(x, z) }, "What is there now") : null, ui.go(one),
    ui.more(h("dl", {}, one.built ? ui.fact("From the year", String(one.built), "t") : null, ui.near(x, z)), one.gone ? h("p", { class: "soft" }, "This is gone. You will not see it any more.") : null, sources([one])), ui.hoodLine(x, z)];
}
export const item = (one, more = "") => ui.h("button", { class: "item", onclick: () => ui.show(one) }, ui.h("b", {}, one.n), ui.h("em", {}, more), ui.h("small", {}, one.what));
// The same name with or without words such as "the" and "building", so that a page does not say its name twice.
const LOOSE = /\b(the|de|het|and|building|theat(re|er)|cinema|museum|hotel|cafe|ship|memorial|gardens?|county|city|house|kerk|church|mission|santa barbara|long beach|groningen|skate ?park|s)\b/g, bare = (key) => key.replace(LOOSE, " ").replace(/\s+/g, " ").trim() || key;

// ================================================================ on the map

export const titled = new Set();
// Far away a quiet dot, close by its title, and a soft glow when you are there. Close to you, or else to the middle of the map.
export function labels(me, eye, project, free, small, titles) {
  titled.clear(); if (!shown) return []; const { h } = ui, out = [], from = me ?? eye; let named = 0;
  for (const one of [...list].sort((a, b) => off(a, from.x, from.z) - off(b, from.x, from.z))) {
    const s = project(one.x, height(one.x, one.z) + 5, one.z); if (!s) continue; const d = off(one, from.x, from.z), old = heard.has(one.id), there = !old && (me ? d < reachOf(one) + 15 : eye.far < 700 && d < eye.far * 0.13), near = eye.far < 2600 && d < Math.max(there ? 1e4 : 0, eye.far * 0.42), title = titles && near && named < (small ? 4 : 9) && free(s[0] - 12, s[1] - 10, 30 + one.n.length * 7.2, 20); if (!title && !free(s[0] - 7, s[1] - 7, 14, 14)) continue; if (title) { named++; titled.add(one.n); }
    out.push([h("span", { class: "told" + (title ? " near" : "") + (there ? " there" : "") + (old ? " heard" : ""), style: "transform:translate(" + s[0] + "px," + s[1] + "px)" }, h("i"), title ? one.n : null), { px: s[0], py: s[1], pin: one }]);
  }
  return out;
}

// ================================================================ along a line

const measure = (line) => { const at = [0]; for (let k = 1; k < line.length; k++) at.push(at[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])); return at; };
const pointAt = (line, at, d) => { const v = Math.max(0, Math.min(at.at(-1), d)); let a = 1, b = at.length - 1; while (a < b) { const m = (a + b) >> 1; if (at[m] >= v) b = m; else a = m + 1; } const t = (v - at[a - 1]) / (at[a] - at[a - 1] || 1); return [line[a - 1][0] + (line[a][0] - line[a - 1][0]) * t, line[a - 1][1] + (line[a][1] - line[a - 1][1]) * t]; };
// How far a place is from the line, how far along, and on which side: 1 is right, -1 is left. With last it prefers the piece where you were, because a way can cross itself.
function beside(line, at, x, z, last = null) {
  let best = { off: Infinity, score: Infinity, d: 0 }; for (let k = 1; k < line.length; k++) { const [ax, az] = line[k - 1], dx = line[k][0] - ax, dz = line[k][1] - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), away = Math.hypot(x - ax - dx * t, z - az - dz * t), d = at[k - 1] + Math.sqrt(l) * t, score = away + (last === null ? 0 : Math.min(120, Math.abs(d - last) * 0.08)); if (score < best.score) best = { off: away, d, score }; }
  const [ax, az] = pointAt(line, at, best.d - 18), [bx, bz] = pointAt(line, at, best.d + 18); return { ...best, side: best.off < 6 ? 0 : Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax)) };
}
// Big roads, in cells of 60 metres, to know when one has to be crossed.
const BIG = /^(trunk|primary|secondary|tertiary)$/; let cells = null;
function bigRoads() { if (cells) return cells; cells = new Map(); for (let i = 0; i < network.count; i++) { if (!BIG.test(network.kind(i))) continue; const line = network.line(i).map((p) => toMap(...p)); for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), seen = new Set(); for (let s = 0; s <= l; s += 20) { const key = Math.floor((a[0] + ((b[0] - a[0]) * s) / (l || 1)) / 60) + "_" + Math.floor((a[1] + ((b[1] - a[1]) * s) / (l || 1)) / 60); if (seen.has(key)) continue; seen.add(key); if (!cells.has(key)) cells.set(key, []); cells.get(key).push([a, b]); } } } return cells; }
// Does a big road cross here, when you go this way? One that runs along with you does not count.
function crosses(x, z, way) { const all = bigRoads(); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b] of all.get(Math.floor(x / 60) + i + "_" + (Math.floor(z / 60) + j)) ?? []) { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 6 && Math.abs(Math.sin(Math.atan2(dz, dx) - way)) > 0.55) return true; } return false; }

const swing = (line, at, d) => { const a = pointAt(line, at, d - 22), b = pointAt(line, at, d), c = pointAt(line, at, d + 22), t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return (Math.atan2(Math.sin(t), Math.cos(t)) * 180) / Math.PI; };
// Everything that happens along a way: the turns, the big crossings and the stories.
let tourOf = null, tour = null;
export function along(way) {
  if (!way) return null; if (tourOf === way) return tour; tourOf = way; const { line } = way, at = measure(line), whole = at.at(-1), found = [], big = [], stories = [];
  for (let d = 20; d < whole - 20; d += 5) { const t = swing(line, at, d); if (Math.abs(t) < 42) continue; const last = found.at(-1); if (last && d - last.d < 40) { if (Math.abs(t) > Math.abs(last.t)) Object.assign(last, { d, t }); } else found.push({ d, t }); }
  let sum = 0; const names = (way.segments ?? []).map((s) => { const one = { name: /\broute\b/i.test(network.name(s.street) ?? "") ? null : network.name(s.street), from: sum, to: sum + s.metres }; sum += s.metres; return one; }), scale = sum / (whole || 1), streetAt = (d) => names.find((n) => n.name && n.to > (d + 6) * scale && n.from < (d + 40) * scale)?.name ?? null; let on = streetAt(0);
  const turns = found.map(({ d, t }) => { const [x, z] = pointAt(line, at, d), street = streetAt(d), into = street && street !== on ? street : null, mark = list.filter((one) => one.call && !one.gone && !one.about && off(one, x, z) < 38).sort((a, b) => off(a, x, z) - off(b, x, z))[0]; on = street ?? on; return { d, x, z, right: t > 0, says: (Math.abs(t) < 65 ? "Bear " : "Turn ") + (t > 0 ? "right" : "left") + (mark ? " at " + mark.call : ""), into, stay: !into && !mark ? street : null }; });
  for (let d = 10; d < whole - 10; d += 5) { const [x, z] = pointAt(line, at, d), [ax, az] = pointAt(line, at, d - 8), [bx, bz] = pointAt(line, at, d + 8); if ((!big.length || d - big.at(-1) > 25) && crosses(x, z, Math.atan2(bz - az, bx - ax))) big.push(d); }
  for (const one of list) { if (one.about) continue; const p = beside(line, at, one.x, one.z); if (p.off < reachOf(one)) stories.push({ one, d: p.d, side: p.side }); }
  return (tour = { line, at, whole, turns, big, stories: stories.sort((a, b) => a.d - b.d) });
}
export const forget = () => { tourOf = null; }, metresAt = (way, d) => pointAt(along(way).line, along(way).at, d);
const SIDE = { 1: "On your right", 0: "Right here", "-1": "On your left" }, turnText = (t) => t.says + (t.into ? ", into " + t.into : t.stay ? ", and stay on " + t.stay : "") + ".";
export function routePart(way, minutes) {
  const got = along(way); if (!got?.stories.length) return null; const { h } = ui, row = ({ one, d, side }) => h("button", { class: "item", onclick: () => ui.show(one) }, h("b", {}, one.n), h("em", {}, d < 60 ? "at the start" : "after " + minutes(way.seconds * (d / got.whole))), h("small", {}, SIDE[side] + ". " + one.what));
  return h("section", { class: "passes" }, h("h2", {}, got.stories.length === 1 ? "You pass 1 story" : "You pass " + got.stories.length + " stories"), got.stories.slice(0, 5).map(row), got.stories.length > 5 ? h("details", {}, h("summary", {}, (got.stories.length - 5) + " more"), h("div", {}, got.stories.slice(5).map(row))) : null);
}
// After a ride. Worked out from the ride when you look, so it is not written down anywhere.
export function passed(points) { const line = points.map((p) => toMap(p.lng, p.lat)); if (line.length < 2) return []; const at = measure(line); return list.filter((one) => !one.about).map((one) => [beside(line, at, one.x, one.z), one]).filter(([p, one]) => p.off < reachOf(one)).sort((a, b) => a[0].d - b[0].d).map(([, one]) => one); }

// ================================================================ the voice

const MODES = ["off", "way", "all"], synth = globalThis.speechSynthesis ?? null; export const SAYS = { off: "Off", way: "Directions", all: "Directions and stories" }; export let mode = "off";
function look() { const one = $("sound"); one.dataset.state = mode; one.title = "Sound: " + SAYS[mode].toLowerCase(); one.setAttribute("aria-label", one.title); one.replaceChildren(sound(mode)); }
// Voices that work over the internet would get your streets and stories, so they are left out.
const voice = (lang) => { const all = (synth?.getVoices() ?? []).filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang)); return all.find((v) => v.default) ?? all.find((v) => /us|gb|nl/i.test(v.lang.slice(2))) ?? all[0] ?? null; };
export function setMode(next) { mode = next; ui.keep("sound", next); look(); if (next === "off") hush(); else if (next === "way" && telling) hush(); const none = next !== "off" && !voice("en"); ui.say(none ? "Sound: " + SAYS[next].toLowerCase() + ". But this browser has no English voice of its own, so it stays quiet." : "Sound: " + SAYS[next].toLowerCase()); if (next !== "off" && !none) { const wake = new SpeechSynthesisUtterance(" "); wake.volume = 0; synth.speak(wake); } ui.changed(); }

let job = null, waiting = null, turnNo = 0, hold = false, telling = null, holdFor = 0;
export const speaking = () => !!job;
export function hush() { turnNo++; job = waiting = null; const was = telling; telling = null; synth?.cancel(); if (was) ui.changed(true); }
function next() {
  if (!job) return; if (job.story && hold) return; if (job.k >= job.parts.length) { const { story: done } = job; job = null; if (done) { telling = null; hear(done); ui.changed(true); } if (waiting) { job = waiting; waiting = null; next(); } return; }
  const mine = turnNo, [text, lang] = job.parts[job.k], one = new SpeechSynthesisUtterance(text), v = voice(lang) ?? voice("en"); if (!v) return hush(); one.voice = v; one.lang = v.lang; one.rate = 0.98; one.onend = () => { if (mine !== turnNo) return; job.k++; next(); }; one.onerror = () => { if (mine === turnNo) hush(); }; synth.speak(one);
}
const storyParts = (one, side) => [[(side === undefined ? "" : SIDE[side] + ": ") + one.n + ".", "en"], [one.what + ".", "en"], ...one.tell.split(/(?<=[.!?]) (?=[A-Z])/).map((s) => [s, "en"])];
function tellStory(one, side) { if (!voice("en")) return false; hush(); telling = one; job = { parts: storyParts(one, side), k: 0, story: one }; next(); return true; }
function listenTo(one) { hold = false; if (!tellStory(one)) ui.say("This browser has no English voice of its own. You can read the story."); ui.changed(true); }
// Directions go first. A story that is busy waits, and goes on with the sentence where it was.
function direct(parts) { if (!voice("en")) return; const story1 = job?.story ? job : waiting; turnNo++; synth.cancel(); waiting = story1; job = { parts, k: 0 }; next(); }
const NAMED = NL ? "nl" : "en";      // street names in the language of the city, when the device has that voice

// ================================================================ while you move

let state = { d: null, x: null, z: null, turn: null, off: 0, near: null, told: new Set() };
export const begin = () => { state = { d: null, x: null, z: null, turn: null, off: 0, near: null, told: new Set() }; hold = false; if (telling || job) hush(); glance(null, null); };
// A new way under your wheels: the line is another one, what you heard already stays heard.
export const rerouted = () => { state = { ...state, d: null, turn: null, off: 0, there: false }; glance(null, state.near); };
export const announce = (text) => { if (mode !== "off") direct([[text, "en"]]); };
// One line of our own in the panel, such as the bus that you wait for.
export function note(text, action = null) { const box = $("ahead"), key = "note/" + text; if (!box || box.dataset.key === key) return; box.dataset.key = key; box.hidden = false; box.replaceChildren(ui.h("b", {}, text), ...(action ? [ui.h("button", { class: "quiet", onclick: action[1] }, action[0])] : [])); }
function glance(text, one) { const box = $("ahead"); if (!box) return; const key = text + "/" + one?.id; if (box.dataset.key === key) return; box.dataset.key = key; box.hidden = !text && !one; box.replaceChildren(...[text ? ui.h("b", {}, text) : null, one ? ui.h("button", { class: "quiet", onclick: () => ui.open({ kind: "story", id: one.id }) }, ui.h("small", {}, "Story here"), one.n) : null].filter(Boolean)); }
// Called for every new place, from a ride, from the dot on the map or from flying along. speed in metres a second.
// Gives back how much slower to fly: slow next to a story, so that you can read or hear it.
export function moved(x, z, speed, way = null, flying = false) {
  const got = along(way), step = state.x === null ? 0 : Math.hypot(x - state.x, z - state.z); let ahead = null, busy = false, one = null, side;
  if (got) {
    const here = beside(got.line, got.at, x, z, state.d); state.off = here.off > 45 ? state.off + 1 : 0;
    if (here.off <= 45) { state.d = here.d; ahead = got.turns.find((t) => t.d > here.d - 4) ?? null; const left = ahead ? ahead.d - here.d : Infinity, early = Math.max(32, Math.min(90, speed * 8)); if (ahead && left < early && state.turn !== ahead) { state.turn = ahead; if (mode !== "off") direct([[(left > 18 ? "In " + Math.round(left / 10) * 10 + " meters: " : "") + ahead.says + (ahead.into ? ", into" : ahead.stay ? ", and stay on" : ""), "en"], ...(ahead.into ?? ahead.stay ? [[ahead.into ?? ahead.stay, NAMED]] : [])]); }
      if (got.whole - here.d < 25 && !state.there) { state.there = true; if (flying) announce("You are there."); } busy = left < 45 || got.big.some((d) => d > here.d - 12 && d < here.d + Math.max(35, speed * 7));
      const close = got.stories.find((s) => Math.abs(s.d - here.d) < 40 && !state.told.has(s.one.id) && !heard.has(s.one.id)); one = close?.one ?? null; side = close?.side; }
  } else if (step > 2) { const dir = Math.atan2(z - state.z, x - state.x); for (let s = 0; s <= Math.max(35, speed * 7) && !busy; s += 6) busy = crosses(x + Math.cos(dir) * s, z + Math.sin(dir) * s, dir); state.dir = busy; } else busy = !!state.dir;
  if (step > 2 || state.x === null) { state.x = x; state.z = z; }
  if (!got || state.off) { one = list.filter((s) => !s.about && !heard.has(s.id) && !state.told.has(s.id) && off(s, x, z) < reachOf(s)).sort((a, b) => off(a, x, z) - off(b, x, z))[0] ?? null; side = undefined; }
  hold = busy; clearTimeout(holdFor); if (!hold && job?.story && !synth?.speaking) next(); else if (hold && !flying) holdFor = setTimeout(() => { hold = false; if (job?.story && !synth?.speaking) next(); }, 40000);
  if (one && mode === "all" && !busy && !job && voice("en")) { state.told.add(one.id); tellStory(one, side); state.near = one; } else if (one) state.near = one; else if (state.near && !telling && off(state.near, x, z) > reachOf(state.near) + 25) state.near = null;
  const words = ahead ? (ahead.d - state.d > 18 ? (ahead.d - state.d >= 995 ? ((ahead.d - state.d) / 1000).toFixed(1) + " km: " : Math.round((ahead.d - state.d) / 10) * 10 + " m: ") : "Now: ") + turnText(ahead) : got && state.off > 3 ? "You left the route" : got && state.there && !way.part ? "You are there" : null; glance(words, state.near);
  if (flying) { const now = telling ?? got?.stories.find((s) => state.d > s.d - 45 && state.d < s.d + 35)?.one ?? null, turn = !now && ahead && ahead.d - state.d < 60 ? ahead : null; card(now, turn); return now ? (telling ? 0.05 : Math.min(0.5, 80 / (3.2 + (now.what + now.tell).length / 16) / 26)) : turn ? 0.6 : 1; }
  return 1;
}
let onCard = null; export function card(one, turn) { const key = one ?? turn ?? null; if (key === onCard) return; onCard = key; const box = $("told"), { h } = ui; box.hidden = !key; if (one) box.replaceChildren(h("strong", {}, one.n), h("p", { class: "what" }, one.what), h("p", {}, one.tell)); else if (turn) box.replaceChildren(h("b", {}, turnText(turn))); }
export const landed = () => { card(null, null); hush(); begin(); };

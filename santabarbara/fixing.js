// One way of fixing things, however you get there: what the map thinks, lit up, and ways to change it. "Is this right?" is how the app asks (checking.js), this is the page.
// What is there and what you think of it are two things. The first corrects the map and teaches the guess; the second only changes what the app suggests to you.
// The guess is always kept beside what you said, with the date. Everything stays in this browser, and nothing is shared unless you choose it (sharing.js).
import * as store from "./app/js/store.js";
import * as known from "./app/js/guide/spots.js";
import * as phone from "./app/js/guide/city.js";
import { distance } from "./app/js/routes.js";
import * as W from "./world.js";
import * as whole from "./whole.js";
import { SCORE } from "./sources.js";
import { eye, groundAt, redraw } from "./engine.js";
import * as shots from "./shots.js";

const { CITY, toMap, toEarth } = W, { network } = phone, copy = (one) => (one === undefined ? undefined : JSON.parse(JSON.stringify(one))), today = () => new Date().toISOString().slice(0, 10), clip = (v) => Math.max(0, Math.min(1, v)), size = Math.hypot;
const lower = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s), upper = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s), five = (p) => p.map((v) => Math.round(v * 1e6) / 1e6);
const OLD = 548;      // days: after a year and a half a check is asked again
let ui = null;

// ================================================================ what you said

// key -> { key, kind: "spot" | "street" | "place" | "house", city, name, what, at, guess, said, date, before, secret }. For a street also pieces: [[lng, lat, way, metres], ...].
export const fixes = new Map(store.read("atlas-fixes", []));
const save = () => store.keep("atlas-fixes", [...fixes]);
export const mine = () => [...fixes.values()].filter((one) => one.city === CITY);
const says = (said) => Object.keys(said ?? {}).some((key) => said[key] !== null && said[key] !== undefined && said[key] !== "");
const MONTH = (date) => new Date(date + "T12:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
export const isOld = (fix) => !!fix && (Date.now() - Date.parse(fix.date)) / 86400000 > OLD;

// ---------------------------------------------------------------- spots: the guess stays in "first", what you said lies on top of it

const GOOD = { asphalt: 1, concrete: 1, concrete_slabs: 0.9, sealed: 0.9, tiles: 0.65, concrete_blocks: 0.55, bricks: 0.45 }, first = new Map();      // the same numbers as atlas-spots.js
const OWN = ["h", "l", "steps", "paving", "to", "rails", "ramp", "gutter", "lift", "made", "edge", "works"];
const firstOf = (s) => { if (!first.has(s.id)) first.set(s.id, copy({ at: s.at, lines: s.lines, ...Object.fromEntries(OWN.map((key) => [key, s[key]])), x: s.x })); return first.get(s.id); };
export const isGone = (s) => !!fixes.get(s.id)?.said.gone || known.said.get(s.id)?.value === "none";
function dress(s) {
  const was = firstOf(s), said = fixes.get(s.id)?.said ?? {}; s.at = said.at ?? was.at; s.lines = said.line ? [said.line, ...was.lines.slice(1)] : was.lines; for (const key of OWN) s[key] = said[key] ?? was[key];
  // Your numbers go into the guess for this spot. How much room and traffic there is stays as it was, because nobody measured that again.
  if (was.x) s.x = { ...was.x, ...(said.paving ? { ground: GOOD[said.paving] ?? 0.3 } : {}), ...(s.kind === "ledge" && said.h ? { shape: clip(1 - Math.abs(said.h - 42) / 30) } : {}), ...(s.kind === "ledge" && said.l ? { size: clip(said.l / 12) } : {}), ...(s.kind === "stairs" ? { ...(said.steps ? known.byStep(said.steps) : {}), busy: s.to && s.to !== "way" ? 1 : 0 } : {}) };
}
// A new harvest can give a spot another name. Then the closest one of its kind takes over what you said.
{ const all = known.all(), names = new Set(all.map((s) => s.id)); let renamed = false;
  for (const [key, fix] of [...fixes]) if (fix.kind === "spot" && fix.city === CITY && !names.has(key)) { const near = all.filter((s) => s.kind === fix.sort && !fixes.has(s.id)).map((s) => [phone.metresBetween(s.at, fix.at), s]).sort((a, b) => a[0] - b[0])[0]; if (near && near[0] < 15) { fixes.delete(key); fix.key = near[1].id; fixes.set(fix.key, fix); renamed = true; } }
  if (renamed) save(); for (const s of all) if (fixes.has(s.id)) dress(s); }
// The guess learns again, without changing any answer.
// "Yes, that is right" and "Not there" say whether something is there, not whether it is good. What used to be here says more about old data than about a bad guess.
const WRONG = { used: -0.3, reach: 0, closed: 0, shut: 0 };
const relearn = () => { known.seen.clear(); for (const fix of mine()) if (fix.kind === "spot") { if (fix.said.gone) known.seen.set(fix.key, WRONG[fix.said.wrong] ?? -1); else if (fix.said.right || fix.said.notspot) known.seen.set(fix.key, 1); } known.relearn(); };
if (mine().some((fix) => fix.kind === "spot")) relearn();

// ---------------------------------------------------------------- places of the map: shops, toilets, artworks

const away = new Map();                                    // what is gone, so that it can come back
const listsOf = () => [ui.places, ui.things, ui.finds()], keyFor = (p) => { p.at0 ??= p.at; return (p.fixKey ??= p.o ? "place/" + p.o : "find/" + (p.k ?? "") + "/" + p.at0.join(",")); };
function dressPlace(p, list) {
  const said = fixes.get(keyFor(p))?.said ?? {}; p.at0 ??= p.at; const at = said.at ?? p.at0, [x, z] = toMap(...at); p.at = at; p.x = x; p.z = z;
  const n = list.indexOf(p); if (said.gone) { if (n >= 0) list.splice(n, 1); if (!away.has(p.fixKey)) away.set(p.fixKey, []); if (!away.get(p.fixKey).some(([one]) => one === p)) away.get(p.fixKey).push([p, list]); } else if (n < 0) list.push(p);
}
// One thing on OpenStreetMap can be in our lists twice. Both follow.
function dressAll(key) { const all = listsOf().flatMap((list) => list.filter((p) => p.at && keyFor(p) === key).map((p) => [p, list])).concat(away.get(key) ?? []); away.delete(key); for (const [p, list] of all) dressPlace(p, list); }
export function fit(list) { const some = mine().filter((fix) => fix.kind === "place"); if (some.length) for (const p of [...list]) if (p.at && fixes.has(keyFor(p))) dressPlace(p, list); }

// ---------------------------------------------------------------- streets: the paving lives with the marks (phone-city.js), here is when and what it was

const pieceOf = (i) => { const line = network.line(i), a = line[(line.length - 1) >> 1], b = line[line.length >> 1]; return [...five([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), network.way[i], Math.round(network.length[i] * 100) / 100]; };
export const idOf = ([lng, lat, way, metres]) => phone.pieceAt({ lng, lat, piece: [way, metres] });
let byPiece = new Map(); const sortPieces = () => { byPiece = new Map(); for (const fix of mine()) if (fix.kind === "street") for (const piece of fix.pieces) { const i = idOf(piece), had = byPiece.get(i); if (i !== undefined && (!had || had.date <= fix.date)) byPiece.set(i, fix); } };
sortPieces();
export const streetFix = (ids) => { const some = new Set(ids.map((i) => byPiece.get(i))); return some.size === 1 ? [...some][0] ?? null : null; };
export const placeKey = (p) => keyFor(p), streetRef = (ids) => streetFix(ids)?.key ?? streetKey(ids);
const streetKey = (ids) => "street/" + pieceOf(ids[0]).join(",") + "/" + ids.length;
const usual = (ids) => { const [what, share] = whole.madeOf(ids)[0] ?? [null, 0]; return share > 0.25 ? what : null; };
// ---------------------------------------------------------------- buildings: their name, the entrance, new or gone. How they look in 3D stays as it is

const inRing = (ring, [x, z]) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };
// A building has no name of its own in our data, so its place is its name. A later map can draw it a bit differently: then what lies inside its walls still belongs to it.
export function houseKey({ x, z, ring }) { const at = five(toEarth(x, z)).map((v) => v.toFixed(5)).join(","), fresh = "house/" + at; if (fixes.has(fresh) || !ring) return fresh; return [...fixes.keys(), ...shots.refs()].find((key) => key.startsWith("house/") && inRing(ring, toMap(...key.slice(6).split(",").map(Number)))) ?? fresh; }
const houseAt = (key) => key.slice(6).split(",").map(Number);
export const houseSaid = (one) => fixes.get(houseKey(one))?.said ?? {};
function changeHouse(key, called, said, text) { const had = copy(fixes.get(key)), at = houseAt(key); put(key, () => ({ kind: "house", name: called, what: "Building", at, guess: { at, ...madeBy() } }), said); save(); done(text ?? "Saved.", () => { if (had) fixes.set(key, had); else fixes.delete(key); save(); done("Undone."); }); }

// Your ride felt something else than what you said it is made of.
export const felt = (i) => { if (!phone.corrections.has(i) || !phone.felt.has(i)) return null; const passes = phone.felt.get(i), mean = passes.reduce((s, one) => s + Math.min(10, one.raw * (phone.after.factors.get(one.gear)?.factor ?? 1)), 0) / passes.length, said = phone.after.predict(phone.corrections.get(i), ["footway", "pedestrian", "path"].includes(network.kind(i)) ? "footpath" : network.kind(i) === "cycleway" ? "bike path" : "road").value; return Math.abs(mean - said) > 3 ? (mean < said ? "smoother" : "rougher") : null; };

// ================================================================ changing something, and what that did to the other guesses

const KINDS = { ledge: ["wall", "walls"], bench: ["bench", "benches"], hill: ["hill", "hills"], smooth: ["smooth street", "smooth streets"], cover: ["covered place", "covered places"], stairs: ["stairs", "stairs"] };
const guesses = () => new Map(known.all().filter((s) => s.x && !known.said.has(s.id)).map((s) => [s.id, [Math.round(s.p * 100), s.kind]])), rolls = () => Uint16Array.from(phone.after.value, (v) => Math.round(v * 10));
// Only what really shows another number counts.
function others(before, self) { const now = guesses(), kinds = new Map(); for (const [id, [p, kind]] of now) if (id !== self && before.has(id) && before.get(id)[0] !== p) kinds.set(kind, (kinds.get(kind) ?? 0) + 1); const n = [...kinds.values()].reduce((a, b) => a + b, 0); return !n ? "" : " This also changed the guess for " + n.toLocaleString("en-GB") + " " + (kinds.size === 1 ? KINDS[[...kinds.keys()][0]][n === 1 ? 0 : 1] : "spots") + " like it."; }

function put(key, make, said) {
  const had = fixes.get(key), next = { ...(had?.said ?? {}), ...said }; for (const name of Object.keys(next)) if (next[name] === null || next[name] === undefined || next[name] === "") delete next[name];
  if (!says(next) && !had?.secret) { fixes.delete(key); return; }
  const fix = had ? { ...had, said: next } : { key, city: CITY, ...make(), said: next, before: [] };
  // What you said on another day stays readable. What you change on the same day is one answer.
  if (had && had.date !== today() && says(had.said)) fix.before = [...(had.before ?? []), { said: had.said, date: had.date }].slice(-5); fix.date = today(); fixes.set(key, fix);
}
// Which map and which rule the guess came from. Without it nobody can tell later if a newer guess is better.
const madeBy = () => ({ data: String(W.index.made).slice(0, 10) });
const realOf = (s) => known.all().find((one) => one.id === s.id) ?? s;      // the copies on the map keep their place in x and z, the real one what the guess is made of
const makeSpot = (given) => () => { const s = realOf(given), was = firstOf(s); return { kind: "spot", sort: s.kind, name: s.name, what: s.what, at: was.at, guess: copy({ at: was.at, line: was.lines?.[0] ?? null, ...Object.fromEntries(OWN.map((key) => [key, was[key]])), chance: s.p === undefined || known.said.has(s.id) ? undefined : Math.round(s.p * 100) / 100, ...madeBy(), rule: known.RULE }) }; };
const makePlace = (p) => () => ({ kind: "place", name: ui.nameOf(p), what: ui.kindSays(p) || "Place", at: p.at0 ?? p.at, guess: { at: p.at0 ?? p.at, ...madeBy() } });

// said: only what changes; null takes an answer away. Undo brings back exactly what was.
// value: what you think of it from now on, when an answer goes away that stood in its place.
export function changeSpot(s, said, text, value = null) {
  const real = realOf(s), had = copy(fixes.get(s.id)), answer = known.said.get(s.id), before = guesses(); if (said.gone === null) said = { ...said, wrong: null }; if (said.at === null) said = { ...said, off: null }; put(s.id, makeSpot(real), said);
  const now = fixes.get(s.id)?.said ?? {}; if (now.gone) known.say(real, "none"); else if (now.notspot) known.say(real, "notspot", now.why); else if (["none", "notspot"].includes(answer?.value)) known.say(real, value); dress(real); relearn(); save(); ui.spotChanged(real, isGone(real));
  done((text ?? "Saved.") + others(before, s.id), () => { if (had) fixes.set(s.id, had); else fixes.delete(s.id); known.say(real, answer?.value ?? null); if (answer) { known.said.set(s.id, answer); store.keep("said", [...known.said]); } dress(real); relearn(); save(); ui.spotChanged(real, isGone(real)); done("Undone."); });
}
export function changePlace(p, said, text) { const key = keyFor(p), had = copy(fixes.get(key)); if (said.gone === null) said = { ...said, wrong: null }; if (said.at === null) said = { ...said, off: null }; put(key, makePlace(p), said); save(); dressAll(key); ui.placeChanged(); done(text ?? "Saved.", () => { if (had) fixes.set(key, had); else fixes.delete(key); save(); dressAll(key); ui.placeChanged(); done("Undone."); }); }
export async function changeStreet(ids, said, text) {
  const old = streetFix(ids), key = old && old.pieces.length === ids.length ? old.key : streetKey(ids), had = copy(fixes.get(key)), before = rolls(), chosen = "paving" in said; let was = null;
  put(key, () => ({ kind: "street", name: network.name(ids[0]) ?? known.nameNear(pieceOf(ids[0]).slice(0, 2)), what: ui.streetWord(network.kind(ids[0])), at: pieceOf(ids[0]).slice(0, 2), pieces: ids.map(pieceOf), guess: { paving: usual(ids), rolls: Math.round(phone.after.value[ids[0]] * 10) / 10, known: phone.after.state[ids[0]] !== 0, ...madeBy() } }), said); save(); sortPieces();
  if (chosen) { was = await phone.markStreets(ids.map((i) => [i, { paving: said.paving }])); phone.learn(); }
  const self = new Set(ids), n = chosen ? rolls().reduce((sum, v, i) => sum + (v !== before[i] && !self.has(i) ? 1 : 0), 0) : 0, back = async () => { if (had) fixes.set(key, had); else fixes.delete(key); save(); sortPieces(); if (was) { await phone.markStreets(was); phone.learn(); ui.streetChanged("Undone.", null); } else done("Undone."); };
  const line = (text ?? "Saved.") + (n ? " This also changed the guess for " + n.toLocaleString("en-GB") + (n === 1 ? " piece of street" : " pieces of street") + " like it." : ""); if (chosen) ui.streetChanged(line, back); else done(line, back);
}
const done = (text, undo = null) => { ui.say(text, undo ? ["Undo", undo] : null); ui.render(); };

// What you think of it. Good, or not: that only changes what the app suggests to you.
const THINK = [["good", "Good"], ["no", "Not for me"]], BEFORE = { quiet: "Too busy", banned: "Not allowed", ground: "Bad ground", room: "No room" };
// It is there, but it is not a skate spot. That is about the place, so it is kept with what you fixed. Why, and what it is then, can be skipped.
export const USES = { way: "A way through", bikes: "Into a bike garage", station: "To a station", door: "To a door", sit: "A place to sit" }, LEADS = { bikes: "a bike garage", station: "a station", door: "a door" };
const usesOf = (s) => Object.entries(USES).filter(([id]) => s.kind === "stairs" || !["bikes", "station"].includes(id));
export function opinion(s) {
  if (s.kind === "own" || isGone(s)) return null; const { h } = ui, now = known.said.get(s.id)?.value, list = BEFORE[now] ? [...THINK, [now, BEFORE[now]]] : THINK, real = realOf(s);
  const set = (value) => { const was = known.said.get(s.id), before = guesses(); if (fixes.get(s.id)?.said.notspot) return changeSpot(s, { notspot: null, why: null, use: null }, "Saved. This is only for you.", value); known.say(real, value); ui.spotChanged(real, false); done((value ? "Saved. This is only for you." : "Taken away.") + others(before, s.id), () => { known.say(real, was?.value ?? null); if (was) { known.said.set(s.id, was); store.keep("said", [...known.said]); } ui.spotChanged(real, false); done("Undone."); }); };
  const said = fixes.get(s.id)?.said ?? {}, not = !!said.notspot, chip = (name, on, act) => h("button", { class: "chip", "aria-pressed": String(on), onclick: act }, name), one = (key, id, name) => chip(name, said[key] === id, () => changeSpot(s, { [key]: said[key] === id ? null : id }, "Saved."));
  return h("section", { class: "opinion" }, h("h2", {}, "Is it a good spot?"), h("div", { class: "chips" }, list.map(([value, name]) => chip(name, now === value, () => set(now === value ? null : value))), chip("Not a skate spot", not, () => (not ? changeSpot(s, { notspot: null, why: null, use: null }, "Taken away.") : changeSpot(s, { notspot: true }, "It stays on the map, but not as a skate spot.")))),
    not ? h("div", { class: "why" }, h("b", {}, "Why? You can skip this."), h("div", { class: "chips" }, Object.entries(known.WHYNOT).map(([id, [name]]) => one("why", id, name))), h("b", {}, "What is it then?"), h("div", { class: "chips" }, usesOf(s).map(([id, name]) => (s.kind === "stairs" && id !== "sit" ? chip(name, s.to === id, () => changeSpot(s, { to: said.to === id ? null : id }, "Saved.")) : one("use", id, name))))) : null);
}

// ================================================================ what did we get wrong? Only asked after "Not there" or after moving it, and never needed

const USED = ["used", "It used to be here"], NEVER = ["never", "It was never here"], REACH = ["reach", "It is there, but you cannot get to it"];
export const REASONS = {
  ledge: [["hedge", "It is a hedge"], ["planter", "It is a planter"], ["fence", "It is a fence"], ["steps", "It is steps"], USED, NEVER, REACH],
  bench: [["back", "It has a back"], ["wall", "It is a wall"], ["planter", "It is a planter"], USED, NEVER, REACH],
  stairs: [["ramp", "It is a ramp"], ["level", "It is flat"], ["closed", "The stairs are closed"], USED, NEVER, REACH],
  hill: [["level", "It is flat"], ["steps", "It is steps"], ["closed", "The street is closed"], REACH],
  smooth: [["rough", "It is rough"], ["nostreet", "There is no street"], ["closed", "The street is closed"], REACH],
  cover: [["open", "It is open to the sky"], ["leaks", "It gets wet"], USED, NEVER, REACH],
  park: [["other", "It is something else"], ["shut", "It is closed now"], USED, NEVER, REACH],
  place: [["used", "Closed for good"], ["elsewhere", "It moved to another address"], ["other", "Something else is there now"], ["shut", "Closed for a while"], NEVER, REACH],
};
export const OFF = [["side", "Wrong side of the street"], ["bit", "Only a bit off"], ["far", "In a wrong place altogether"], ["moved", "It was moved"]];
const reasonOf = (kind, id) => REASONS[kind]?.find(([one]) => one === id)?.[1] ?? null;
function wrongPart(kind, said, set) {
  const key = said.gone ? "wrong" : said.at || said.line ? "off" : null, list = key === "wrong" ? REASONS[kind] : key ? OFF : null; if (!list) return null; const { h } = ui;
  return h("div", { class: "why" }, h("b", {}, "What did we get wrong? You can skip this."), h("div", { class: "chips" }, list.map(([id, name]) => h("button", { class: "chip", "aria-pressed": String(said[key] === id), onclick: () => set({ [key]: said[key] === id ? null : id }, "Saved.") }, name))));
}

// ================================================================ what else can be known of stairs and ledges

// name: above the choices. ways: what you can tap. words: how it reads in a line. Nothing here says that a place is accessible: it only tells what is there, and what nobody told us stays "not known".
export const MORE = {
  to: { of: "stairs", name: "Where do they lead?", ways: [["way", "A way through"], ["bikes", "A bike garage"], ["station", "A station"], ["door", "A door"]], words: { way: "a way through", bikes: "to a bike garage", station: "to a station", door: "to a door" } },
  rails: { of: "stairs", name: "A rail to hold", ways: [["none", "None"], ["one", "On one side"], ["both", "On both sides"]], words: { none: "no rail", yes: "a rail", one: "a rail on one side", both: "a rail on both sides" } },
  ramp: { of: "stairs", name: "A ramp beside them", ways: [[true, "Yes"], [false, "No"]], words: { true: "a ramp beside it", false: "no ramp" } },
  gutter: { of: "stairs", name: "A gutter for a bike", ways: [[true, "Yes"], [false, "No"]], words: { true: "a gutter for a bike", false: "no gutter for a bike" } },
  lift: { of: "stairs", name: "A lift close by", ways: [[true, "Yes"], [false, "No"]], words: { true: "a lift close by", false: "no lift close by" } },
  made: { of: "ledge", name: "What is it made of?", ways: [["concrete", "Concrete"], ["stone", "Stone"], ["brick", "Brick"], ["metal", "Metal"], ["wood", "Wood"], ["other", "Something else"]], words: { concrete: "made of concrete", stone: "made of stone", brick: "made of brick", metal: "made of metal", wood: "made of wood", other: "made of something else" } },
  edge: { of: "ledge", name: "The edge", ways: [["smooth", "Smooth"], ["rough", "Rough"], ["metal", "Metal edge"], ["broken", "Broken"], ["stoppers", "Skate stoppers"]], words: { smooth: "smooth edge", rough: "rough edge", metal: "metal edge", broken: "broken edge", stoppers: "skate stoppers on the edge" } },
  works: { of: "ledge", name: "What works on it, if you tried", ways: [["grinds", "Grinds"], ["slides", "Slides"], ["both", "Both"], ["neither", "Neither"]], words: { grinds: "grinds work", slides: "slides work", both: "grinds and slides work", neither: "neither grinds nor slides work" } },
};
const moreOf = (s) => Object.entries(MORE).filter(([, one]) => one.of === (s.kind === "bench" ? "ledge" : s.kind)), ways = (key, value, set) => { const { h } = ui, one = MORE[key]; return h("section", {}, h("h2", {}, one.name), h("div", { class: "chips" }, one.ways.map(([id, name]) => h("button", { class: "chip", "aria-pressed": String(value === id), onclick: () => set({ [key]: value === id ? null : id }) }, name)))); };
// The facts on the page of the thing itself. For stairs always the same ones, because somebody may need to know that we do not know.
export function facts(s) {
  const { h, fact } = ui, said = fixes.get(s.id)?.said ?? {}, how = (key, other = "t") => (said[key] !== undefined ? "y" : other), yes = { true: "Yes", false: "No" }, row = (name, key, text, other) => (s[key] === undefined ? fact(name, "", "u") : fact(name, text, how(key, other)));
  if (s.kind === "stairs") return h("dl", {}, fact("Steps", String(s.steps), said.steps ? "y" : s.sure ? "t" : "e"), row("Where they lead", "to", upper(LEADS[s.to] ?? "a way through"), "e"), row("Rail", "rails", { none: "None", one: "On one side", both: "On both sides", yes: "Yes, sides not known" }[s.rails]), row("Ramp", "ramp", yes[s.ramp]), row("Gutter for a bike", "gutter", yes[s.gutter]), row("Lift close by", "lift", typeof s.lift === "number" ? "About " + Math.max(1, s.lift) + " m away" : yes[s.lift]));
  const some = moreOf(s).filter(([key]) => said[key] !== undefined); return some.length ? h("dl", {}, some.map(([key, one]) => fact({ made: "Made of", edge: "Edge", works: "What works" }[key], one.ways.find(([id]) => id === said[key])?.[1] ?? "", "y"))) : null;
}

// ================================================================ what we think is there, in plain words with numbers

const metresOf = (m) => (m < 100 ? Math.max(1, Math.round(m)) + " m" : distance(m));
const about = (n) => (n < 10 ? Math.round(n * 10) / 10 : Math.round(n)), onGround = (what) => (what && what !== "unknown" ? ", on " + lower(ui.groundWord(what)) : "");
export function thinks(s) {
  if (s.kind === "ledge") return "A " + lower(s.what) + ", about " + Math.round(s.h) + " cm high and " + about(s.l) + " m long" + onGround(s.paving);
  if (s.kind === "bench") return "A bench without a back" + onGround(s.paving);
  if (s.kind === "stairs") return "Stairs with " + (s.sure || fixes.get(s.id)?.said.steps ? "" : "about ") + s.steps + (s.steps === 1 ? " step" : " steps") + (s.tall ? ", " + s.tall.toFixed(1) + " m down" : "") + (s.rails && s.rails !== "none" ? (s.rails === "both" ? ", with a rail on both sides" : ", with a rail") : "") + (LEADS[s.to] ? ", to " + LEADS[s.to] : "") + onGround(s.paving);
  if (s.kind === "hill") return "A hill, " + s.drop.toFixed(1) + " m down over " + distance(s.metres) + ", " + s.top.toFixed(0) + "% at the steepest";
  if (s.kind === "smooth") return "A smooth street, " + distance(s.metres) + onGround(s.paving);
  if (s.kind === "cover") return s.ring ? "A roof, about " + Math.round(s.m) + " m²" : "A " + lower(s.what) + ", about " + Math.round(s.m) + " m long"; return upper(/^[aeiou]/i.test(s.what) ? "an " + lower(s.what) : "a " + lower(s.what));
}
export function unsure(s) {
  if (s.kind === "park" || s.kind === "own") return s.kind === "own" ? "" : "This comes from a list or from the map. Nobody checked it here yet."; const x = realOf(s).x ?? {}, out = [];
  if (s.kind === "stairs" && x.busy && !fixes.get(s.id)?.said.to) out.push("where they lead is a guess from what lies at the end"); if (s.kind === "stairs" && !s.sure && !fixes.get(s.id)?.said.steps) out.push("the steps were counted from heights, not by a person"); if (x.dry === 0) out.push("there is water right behind it"); if (x.room < 0.4 && s.kind !== "smooth" && s.kind !== "hill") out.push("there may be little room"); if (x.quiet < 0.4) out.push("there may be cars close by"); if (!s.paving && ["ledge", "bench", "stairs"].includes(s.kind)) out.push("we do not know the ground");
  return "The computer found this " + (s.kind === "ledge" ? "in the heights of the city" : s.kind === "hill" ? "in the heights and the streets" : s.kind === "smooth" ? "in what mappers wrote about the paving" : "on OpenStreetMap") + ", and nobody looked yet." + (out.length ? " " + upper(out.slice(0, 2).join(", and ")) + "." : "");
}
const status = (fix) => { const { h } = ui; if (!fix || !says(fix.said)) return null; return h("p", { class: "checked" }, "Checked in " + MONTH(fix.date) + "." + (isOld(fix) ? " That is a while ago. Is it still so?" : "")); };
// Which way, seen from something you know.
const WAYS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export function whereIs(x, z, not = null) {
  const near = network.nearest(toEarth(x, z), 45, (i) => !!network.name(i)), street = near ? network.name(near.street) : null; let best = null, least = 95;
  for (const p of [...ui.places, ...ui.finds()]) { if (p.named === false || !p.name || p.name === not || !p.at) continue; const d = size(p.x - x, p.z - z) * (p.found ? 0.7 : 1); if (d < least) { least = d; best = p; } }
  if (!best) return street ? "On " + street : known.nameNear(toEarth(x, z)); const d = Math.round(size(best.x - x, best.z - z)), way = WAYS[(Math.round(Math.atan2(x - best.x, best.z - z) / (Math.PI / 4)) + 8) % 8];
  return (street ? "On " + street + ", " : "") + (d < 12 ? "right beside " : d + " m " + way + " of ") + best.name;
}

// ================================================================ the dot and the ends that you can drag on the map

let hold = null;                                           // { at: [x, z], line: [[x, z], ...] | null, up(at, line) }
const wide = () => Math.max(0.5, Math.min(6, eye.far / 170));
function drawHold() { const { at, line, was } = hold; W.lines("fix-was", hold.moving || size(at[0] - was[0], at[1] - was[1]) > 0.5 ? W.circle(...was, Math.max(0.8, wide())) : null, "#7d8592", wide() * 0.5, 0.7); W.lines("ring", line ? [line] : null, "#ff1f6b", wide() * 1.3, 0.9); ui.moved(); }
export function handles() { if (!hold) return []; const { at, line } = hold; return [...(line && hold.ends ? [{ x: line[0][0], z: line[0][1], end: 0 }, { x: line.at(-1)[0], z: line.at(-1)[1], end: 1 }] : []), { x: at[0], z: at[1], main: true }]; }
export function letGo() { if (!hold) return; hold = null; W.lines("fix-was", null); ui.moved(); }
export const holding = () => !!hold;
// Your finger does not have to be right on the dot: it moves as far as your finger moves, so that you can see it.
export function grab(px, py, touch, project) {
  if (!hold) return null; const reach = touch ? 34 : 18, near = handles().map((one) => { const s = project(one.x, W.height(one.x, one.z) + 0.6, one.z); return s ? [size(s[0] - px, s[1] - py) - (one.main ? 4 : 0), one] : [99, one]; }).sort((a, b) => a[0] - b[0])[0]; if (!near || near[0] > reach) return null;
  const one = near[1], from = groundAt(px, py), start = copy({ at: hold.at, line: hold.line }), mine1 = hold; if (!from) return null; hold.moving = true; let moved = false;
  return { move(x, y) { const g = groundAt(x, y); if (!g || hold !== mine1) return; const dx = g.x - from.x, dz = g.z - from.z; if (!W.inside(start.at[0] + dx, start.at[1] + dz)) return; if (size(x - px, y - py) > 4) moved = true; if (!moved) return;
      if (one.main) { hold.at = [start.at[0] + dx, start.at[1] + dz]; hold.line = start.line?.map(([a, b]) => [a + dx, b + dz]) ?? null; }
      // An end takes the rest of the line along, less and less towards the other end.
      else { const run = [0]; for (let k = 1; k < start.line.length; k++) run.push(run[k - 1] + size(start.line[k][0] - start.line[k - 1][0], start.line[k][1] - start.line[k - 1][1])); const all = run.at(-1) || 1; hold.line = start.line.map(([a, b], k) => { const t = one.end ? run[k] / all : 1 - run[k] / all; return [a + dx * t, b + dz * t]; }); hold.at = middleOf(hold.line); }
      drawHold(); },
    up(cancelled) { mine1.moving = false; if (hold !== mine1) return; if (cancelled || !moved) { Object.assign(hold, start); return drawHold(); } hold.up(five(toEarth(...hold.at)), hold.line?.map((p) => five(toEarth(...p))) ?? null, !one.main); } };
}
const long = (line) => line.reduce((s, p, k) => s + (k ? size(p[0] - line[k - 1][0], p[1] - line[k - 1][1]) : 0), 0);
function middleOf(line) { let left = long(line) / 2; for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]], d = size(b[0] - a[0], b[1] - a[1]); if (d >= left && d) return [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d]; left -= d; } return line[line.length >> 1]; }

// ================================================================ the page

const PAVINGS = ["asphalt", "concrete", "tiles", "bricks", "concrete_blocks", "cobbles", "gravel", "unpaved", "wood"];
const MOVES = new Set(["ledge", "bench", "stairs", "cover", "park", "own"]), LINES = new Set(["ledge", "stairs"]);
export const target = (key) => { const s = known.all().find((one) => one.id === key); if (s) { const [x, z] = toMap(...s.at); return { spot: { ...s, x, z } }; } for (const list of listsOf()) { const p = list.find((one) => one.at && (one.fixKey === key || keyFor(one) === key)); if (p) return { place: p }; } return away.has(key) ? { place: away.get(key)[0][0] } : null; };
const pavingChips = (now, set) => { const { h } = ui; return h("div", { class: "chips" }, PAVINGS.map((id) => h("button", { class: "chip", "aria-pressed": String(now === id), onclick: () => set(now === id ? null : id) }, ui.groundWord(id)))); };
const note = (fix, set) => { const { h } = ui, box = h("textarea", { maxlength: 600, placeholder: "Anything to add? Your own words are fine.", "aria-label": "Your own words", onchange: () => set(box.value.trim()) }); box.value = fix?.said.note ?? ""; return box; };
const stays = () => ui.h("p", { class: "soft" }, "This stays in this browser until you share it yourself. ", mine().length ? ui.h("button", { class: "link", onclick: () => ui.open({ kind: "fixes" }) }, "What you fixed") : null);
const looks = (x, z) => { const { h } = ui, now = ui.viewNow(), to = (id) => () => ui.look(id, x, z); return h("div", { class: "chips" }, h("button", { class: "chip", "aria-pressed": String(now === "drawn" || now === "photo"), onclick: to("3d") }, "Look in 3D"), h("button", { class: "chip", "aria-pressed": String(now === "above"), onclick: to("photo") }, "Photo from above"), h("button", { class: "chip", "aria-pressed": String(now === "simple"), onclick: to("map") }, "Map")); };
const past = (fix, one) => { const { h } = ui; if (!fix || !says(fix.said)) return null; const rows = [["We guessed", inWords(fix.guess ?? {}, fix)], ["You said, " + dayOf(fix.date), inWords(fix.said, fix)], ...(fix.before ?? []).map((old) => ["Before, " + dayOf(old.date), inWords(old.said, fix)])]; return h("details", {}, h("summary", {}, "What we guessed and what you said"), h("dl", {}, rows.map(([a, b]) => [h("dt", {}, a), h("dd", {}, b || "Nothing")])), h("button", { class: "chip in", onclick: () => one(Object.fromEntries(Object.keys(fix.said).map((key) => [key, null]))) }, "Back to the guess")); };
const dayOf = (date) => new Date(date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export function inWords(said, fix) {
  const out = []; if (said.gone) out.push(fix.kind === "house" ? "gone" : "not there"); { const why = reasonOf(fix.kind === "place" ? "place" : fix.sort, said.wrong); if (why) out.push(lower(why)); } if (said.isnew) out.push("a new one now"); if (said.name) out.push("called " + said.name); if (said.entrance) out.push("the entrance is marked"); if (said.right) out.push("that is right"); if (said.at && fix.guess?.at && said !== fix.guess) out.push("moved " + metresOf(phone.metresBetween(said.at, fix.guess.at))); { const why = OFF.find(([id]) => id === said.off)?.[1]; if (why) out.push(lower(why)); } if (said.h) out.push(Math.round(said.h) + " cm high"); if (said.l) out.push(about(said.l) + " m long"); if (said.steps) out.push(said.steps + " steps"); if (said.notspot) out.push("not a skate spot" + (known.WHYNOT[said.why] ? " (" + lower(known.WHYNOT[said.why][0]) + ")" : "")); if (USES[said.use]) out.push(lower(USES[said.use])); for (const [key, about1] of Object.entries(MORE)) if (said[key] !== undefined && about1.words[said[key]]) out.push(about1.words[said[key]]); if (said.paving && said.paving !== "unknown") out.push(lower(ui.groundWord(said.paving))); if (fix.kind === "street" && said === fix.guess && !said.paving) out.push("not known"); if (said === fix.guess && !out.length) out.push(lower(fix.what)); if (said.note) out.push("“" + said.note + "”"); return upper(out.join(", "));
}

// Your photos of it, and one tap for a problem there. On every page that fixes something.
const camera = (ref, also = []) => shots.row({ ref, also, label: "Add a photo" });
const trouble = (x, z, to, name) => ui.h("button", { class: "chip in", onclick: () => ui.problem(x, z, { to, name }) }, "There is a problem here");
const foot = (page) => (page.ask ? ui.next(page) : null);
function spotPage(s, page) {
  const { h } = ui, fix = fixes.get(s.id), gone = isGone(s), set = (said, text) => changeSpot(s, said, text), was = firstOf(realOf(s)), line = s.lines?.[0]?.length > 1 && LINES.has(s.kind) ? s.lines[0].map((p) => toMap(...p)) : null, moved = fix?.said.at || fix?.said.line, movable = MOVES.has(s.kind) && !gone;
  if (movable) { if (!hold?.moving) { hold = { at: [s.x, s.z], was: toMap(...was.at), line, ends: !!line && long(line) > 1.5, up: (at, line1, end) => { const metres = line1 ? long(line1.map((p) => toMap(...p))) : 0; set({ at, line: line1, right: null, gone: null, ...(end && s.kind === "ledge" ? { l: Math.round(metres * 10) / 10 } : {}) }, end ? "Changed." : "Moved " + metresOf(phone.metresBetween(at, was.at)) + "."); } }; drawHold(); } }
  else { letGo(); W.lines("ring", (s.lines ?? []).map((one) => one.map((p) => toMap(...p))), "#ff1f6b", 4); }
  const slide = (label, key, low, high, step, unit) => ui.slide(label, s[key], low, high, step, (v) => (+v ? v + " " + unit : "Not known"), (v) => set({ [key]: +v }));
  return [h("div", {}, h("h1", {}, page.ask ? "Is this right?" : "Fix it"), h("p", { class: "soft" }, whereIs(s.x, s.z, s.name))),
    h("div", {}, h("p", { class: "think" }, gone ? "You said that this is not there." : thinks(s) + "."), status(fix) ?? h("p", { class: "soft" }, unsure(s))), camera(s.id, [shots.placeRef(spotAt(was.at)), shots.placeRef(s)]),
    gone ? h("button", { class: "main", onclick: () => set({ gone: null }, "It is back on your map.") }, "It is there after all") : h("div", { class: "row yesno" }, h("button", { class: "main", "aria-pressed": String(!!fix?.said.right), onclick: () => set({ right: fix?.said.right ? null : true }, fix?.said.right ? "Taken away." : "Thank you. Saved as checked.") }, fix?.said.right ? "You said: right" : "Yes, that is right"), h("button", { class: "quiet", onclick: () => set({ gone: true, right: null, notspot: null, why: null, use: null }, "Away from your map.") }, "Not there")), wrongPart(s.kind, fix?.said ?? {}, set),
    movable ? h("p", { class: "tap" }, line ? "Wrong place, or the wrong side? Drag the pink dot on the map. The small dots are the ends." : "Wrong place? Drag the pink dot on the map to where it is.", moved ? [" ", h("button", { class: "link", onclick: () => set({ at: null, line: null }, "Back to where we guessed it.") }, "Put it back")] : null) : null,
    looks(s.x, s.z), h("div", { class: "later" }, ui.take(s)), gone ? null : note(fix, (text) => set({ note: text || null })), gone ? null : trouble(s.x, s.z, { kind: "fix", key: s.id }, s.name), ui.photo(s, was),
    gone || !["ledge", "bench", "stairs", "cover"].includes(s.kind) ? null : h("details", { open: page.more, ontoggle: (e) => { page.more = e.target.open; } }, h("summary", {}, { ledge: "Its size, what it is made of, the ground", bench: "What it is made of, the ground", stairs: "Steps, rail, ramp, where they lead" }[s.kind] ?? "The ground"), h("div", {}, s.kind === "ledge" ? [slide("How high", "h", 10, 120, 1, "cm"), slide("How long", "l", 1, 60, 0.5, "m")] : s.kind === "stairs" ? slide("How many steps", "steps", 1, 80, 1, "") : null, moreOf(s).map(([key]) => ways(key, s[key], set)), h("section", {}, h("h2", {}, s.kind === "cover" ? "The ground" : "The ground in front of it"), pavingChips(s.paving, (paving) => set({ paving }))))),
    s.kind === "hill" || s.kind === "smooth" ? h("button", { class: "chip in", onclick: () => { const near = network.nearest(s.at, 40); if (near) ui.open({ kind: "fix", parts: s.streets ?? [near.street], more: true }); } }, "What the street is made of") : null,
    opinion(s), secret(fix, () => put(s.id, makeSpot(s), {}), s.id), past(fix, (said) => set(said, "Back to the guess.")), foot(page), stays()];
}
// A secret spot is never in what you share.
const secret = (fix, make, key, called) => ui.h("label", { class: "tick" }, ui.h("input", { type: "checkbox", checked: !!fix?.secret, onchange: (e) => { let one = fixes.get(key); if (!one) { fixes.set(key, { key, city: CITY, ...target2(key, called)(), said: {}, before: [], date: today() }); one = fixes.get(key); } one.secret = e.target.checked; if (!one.secret && !says(one.said)) fixes.delete(key); save(); ui.render(); } }), "Keep this secret, also when I share");
const target2 = (key, called) => { if (key.startsWith("house/")) return () => ({ kind: "house", name: called, what: "Building", at: houseAt(key), guess: { at: houseAt(key) } }); const one = target(key); return one.spot ? makeSpot(one.spot) : makePlace(one.place); };
function placePage(p, page) {
  const { h } = ui, key = keyFor(p), fix = fixes.get(key), gone = !!fix?.said.gone, set = (said, text) => changePlace(p, said, text), name = ui.nameOf(p); W.lines("ring", null);
  if (!gone) { if (!hold?.moving) { hold = { at: [p.x, p.z], was: toMap(...p.at0), line: null, up: (at) => set({ at, right: null }, "Moved " + metresOf(phone.metresBetween(at, p.at0)) + ".") }; drawHold(); } } else letGo();
  return [h("div", {}, h("h1", {}, page.ask ? "Is this right?" : "Fix it"), h("p", { class: "soft" }, whereIs(p.x, p.z, name))), h("div", {}, h("p", { class: "think" }, gone ? "You said that " + name + " is not there." : name + (ui.kindSays(p) ? ", " + lower(ui.kindSays(p)) : "") + "."), status(fix) ?? h("p", { class: "soft" }, "This comes from the map. It can be old or on the wrong spot.")), camera(key, [shots.placeRef(spotAt(p.at0)), shots.placeRef(p)]),
    gone ? h("button", { class: "main", onclick: () => set({ gone: null }, "It is back on your map.") }, "It is there after all") : h("div", { class: "row yesno" }, h("button", { class: "main", onclick: () => set({ right: fix?.said.right ? null : true }, "Saved as checked.") }, fix?.said.right ? "You said: right" : "Yes, that is right"), h("button", { class: "quiet", onclick: () => set({ gone: true, right: null }, "Away from your map.") }, "Not there")), wrongPart("place", fix?.said ?? {}, set),
    gone ? null : h("p", { class: "tap" }, "Wrong place? Drag the pink dot on the map to where it is.", fix?.said.at ? [" ", h("button", { class: "link", onclick: () => set({ at: null }, "Back to where the map had it.") }, "Put it back")] : null), looks(p.x, p.z), gone ? null : note(fix, (text) => set({ note: text || null })), gone ? null : trouble(p.x, p.z, { kind: "fix", key }, name), secret(fix, null, key), past(fix, (said) => set(said, "Back to the map.")), stays()];
}
function streetPage(parts, page) {
  const { h } = ui, i = parts[0], all = whole.streetOf(i), some = page.part ? [i] : parts, name = network.name(i), fix = streetFix(some), byCity = usual(some) ? null : ui.pavedAs(i), made = usual(some) ?? byCity, said = new Set(some.map((k) => phone.corrections.get(k) ?? null)), mine1 = said.size === 1 ? [...said][0] : null, metres = whole.lengthOf(some), odd = felt(i), [x, z] = middleOf(network.line(i).map((p) => toMap(...p))), guess = phone.after.value[i]; letGo(); W.lines("ring", null); whole.lightStreet(some);
  const set = (paving) => changeStreet(some, { paving, right: null }, paving ? "Saved: " + lower(ui.groundWord(paving)) + "." : "Taken away.");
  return [h("div", {}, h("h1", {}, page.ask ? "Is this right?" : "Fix this street"), h("p", { class: "soft" }, (name ? name + ". " : "") + ui.streetWord(network.kind(i)) + ", " + distance(metres) + (name ? "" : ". " + whereIs(x, z)))),
    h("div", {}, h("p", { class: "think" }, mine1 ? "You said: " + lower(ui.groundWord(mine1)) + "." : made ? (byCity ? "The city says: " : "The map says: ") + lower(ui.groundWord(made)) + "." : "What is it made of?"), odd ? h("p", { class: "checked" }, "But on your journey it felt " + odd + " than that. Is it still so?") : status(fix) ?? h("p", { class: "soft" }, made ? byCity ? "It comes from a list of the city, from " + SCORE[W.CITY].year + "." : "A mapper wrote this down. It can be old." : "Nobody wrote it down. Routes now count on " + ui.rollsLike(guess) + " ground here, and that is a guess from streets of the same kind.")),
    camera(streetRef(some)), parts.length > 1 || all.length > 1 ? h("div", { class: "chips" }, h("button", { class: "chip", "aria-pressed": String(!page.part), onclick: () => { page.part = false; page.parts = parts.length > 1 ? parts : all; ui.render(); } }, parts.length > 1 && parts.length < all.length ? "All of this part" : "The whole street"), h("button", { class: "chip", "aria-pressed": String(!!page.part), onclick: () => { page.part = true; ui.render(); } }, "Only one piece")) : null,
    made && !mine1 ? h("button", { class: "main", onclick: () => changeStreet(some, { right: fix?.said.right ? null : true }, "Saved as checked.") }, fix?.said.right ? "You said: right" : "Yes, that is right") : null, h("section", {}, h("h2", {}, made || mine1 ? "Or what is it?" : "Tap what you see there"), pavingChips(mine1, set)),
    looks(x, z), h("div", { class: "later" }, ui.take({ x, z, name: name ?? known.nameNear(toEarth(x, z)) })), note(fix, (text) => changeStreet(some, { note: text || null })), trouble(x, z, { kind: "fix", parts: some, ...(some.length === 1 ? { part: true } : {}) }, name ?? ui.streetWord(network.kind(i))), ui.markPart(some, "this street"), past(fix, (said1) => changeStreet(some, { ...said1, paving: null }, "Back to the guess.")), foot(page), stays()];
}
const spotAt = (at) => { const [x, z] = toMap(...at); return { x, z }; };
function housePage(page) {
  const { h } = ui, { key } = page, fix = fixes.get(key), said = fix?.said ?? {}, at = houseAt(key), middle = toMap(...at), called = page.called ?? fix?.name ?? "This building", set = (more, text) => changeHouse(key, called, more, text), chip = (id, name) => h("button", { class: "chip", "aria-pressed": String(!!said[id]), onclick: () => set({ [id]: said[id] ? null : true, ...(id === "gone" ? { isnew: null } : { gone: null }) }) }, name); ui.markHouse(...middle);
  if (!hold?.moving) { hold = { at: toMap(...(said.entrance ?? at)), was: middle, line: null, up: (to) => set({ entrance: to }, "The entrance is there now.") }; drawHold(); }
  const name = h("input", { class: "text", maxlength: 80, placeholder: "Not known", "aria-label": "Its name", onchange: () => set({ name: name.value.trim() || null }) }); name.value = said.name ?? "";
  return [h("div", {}, h("h1", {}, "Fix this building"), h("p", { class: "soft" }, (called === "This building" ? "" : called + ". ") + whereIs(...middle, called))), status(fix), camera(key), h("section", {}, h("h2", {}, "Its name, if it has one"), name), h("p", { class: "tap" }, said.entrance ? "The pink dot is the entrance." : "Where is the entrance? Drag the pink dot on the map to the door.", said.entrance ? [" ", h("button", { class: "link", onclick: () => set({ entrance: null }, "Taken away.") }, "Take it away")] : null),
    h("section", {}, h("h2", {}, "Is it still like this?"), h("div", { class: "chips" }, chip("gone", "It is gone"), chip("isnew", "There is a new one now")), said.gone || said.isnew ? h("p", { class: "soft" }, "The 3D map keeps drawing the old one until it is made again.") : null), looks(...middle), note(fix, (text) => set({ note: text || null })), trouble(...middle, { kind: "fix", key, called }, called), secret(fix, null, key, called), past(fix, (more) => set(more, "Taken away.")), stays()];
}
const gone404 = () => [ui.h("p", {}, "This is not on the map any more.")];
const kindWord = (fix) => (fix.said.gone ? (fix.kind === "house" ? "Gone. " : "Not there. ") : "") + (fix.kind === "street" ? "Street" : fix.what);
export function setup(given) {
  ui = given; const { h, PAGES, open } = ui; fit(ui.places); fit(ui.things);
  PAGES.fix = (page) => { if (page.parts) return streetPage(page.parts, page); if (page.key.startsWith("house/")) return housePage(page); const one = target(page.key); return !one ? gone404() : one.spot ? spotPage(one.spot, page) : placePage(one.place, page); };
  PAGES.fixes = () => { const list = mine().sort((a, b) => (a.date < b.date ? 1 : -1)); return [h("h1", {}, "What you fixed"), list.length ? h("div", {}, list.map((fix) => h("button", { class: "item", onclick: () => { const [x, z] = toMap(...(fix.said.at ?? fix.at)); ui.fly({ x, z, far: 220 }); open(pageOf(fix)); } }, h("b", {}, fix.name), h("em", {}, dayOf(fix.date)), h("small", {}, kindWord(fix) + ((text) => (text ? ". " + text : ""))(inWords({ ...fix.said, gone: null }, fix)) + (fix.secret ? ". Secret" : ""))))) : h("p", {}, "Nothing yet."), h("div", { class: "chips" }, list.length ? h("button", { class: "chip", onclick: () => open({ kind: "share" }) }, "Share") : null, h("button", { class: "chip", onclick: () => open({ kind: "check" }) }, "More to check")), h("p", { class: "soft" }, "It is only on this device.")]; };
}
export const pageOf = (fix) => (fix.kind === "street" ? { kind: "fix", parts: fix.pieces.map(idOf).filter((i) => i !== undefined) } : { kind: "fix", key: fix.key });
// What lies around a point, the closest first: { d, name, small, to: its page, ref: what a photo of it belongs to, light: show it on the map }. first: the page of what you tapped.
export function nearby(x, z, first = null) {
  const out = [], seen = new Set(), add = (d, name, small, to, ref, light, more = {}) => { const id = JSON.stringify(to); if (!seen.has(id)) { seen.add(id); out.push({ d, name, small, to, ref, light, ...more }); } }, near = network.nearest(toEarth(x, z), 40), named = network.nearest(toEarth(x, z), 40, (i) => !!network.name(i)), ring = (some) => () => { ui.markHouse(null); W.lines("ring", some, "#ff1f6b", 4); }, draw = (ids) => ring(ids.map((i) => network.line(i).map((p) => toMap(...p))));
  for (const one of [near, named]) if (one) { const all = whole.streetOf(one.street), i = one.street, word = ui.streetWord(network.kind(i)), name = network.name(i); add(one.metres, name ? "This piece of " + name : word, name ? word + ", what it is made of" : "What it is made of", { kind: "fix", parts: [i], part: true }, streetRef([i]), draw([i])); if (all.length > 1) add(one.metres + 0.5, "All of " + (name ?? "this " + lower(word)), distance(whole.lengthOf(all)), { kind: "fix", parts: [i, ...all.filter((k) => k !== i)] }, streetRef([i, ...all.filter((k) => k !== i)]), draw(all)); }
  const house = ui.houseNear(x, z); if (house) { const key = houseKey(house); add(house.d, house.name, house.says, { kind: "fix", key, called: house.name }, key, () => { W.lines("ring", [[...house.ring, house.ring[0]]], "#ff1f6b", 4); }, { called: house.called, see: { x: house.x, z: house.z, far: Math.max(120, 3 * Math.max(...house.ring.map(([a, b]) => size(a - house.x, b - house.z)))) } }); }
  for (const s of known.all()) { if (isGone(s)) continue; const [a, b] = toMap(...s.at), d = size(a - x, b - z); if (d < 70) add(d, s.what, s.name, { kind: "fix", key: s.id }, s.id, ring(s.lines?.length ? s.lines.map((line) => line.map((p) => toMap(...p))) : W.circle(a, b, 4))); }
  for (const list of listsOf()) for (const p of list) if (p.at && p.x !== undefined) { const d = size(p.x - x, p.z - z), key = keyFor(p); if (d < 60) add(d, ui.nameOf(p), ui.kindSays(p) || "On the map", { kind: "fix", key }, key, ring(W.circle(p.x, p.z, 6))); }
  const tapped = (row) => (first && (first.key ? row.to.key === first.key : first.house && row.to.key?.startsWith("house/")) ? 0 : 1); const names = new Set(); return out.sort((a, b) => tapped(a) - tapped(b) || a.d - b.d).filter((row) => { const same = row.name + "/" + (row.to.key?.startsWith("stairs/") || row.small === "On the map" ? row.d : row.small); if (names.has(same) || /^(place|find)\//.test(row.to.key ?? "") && names.has(row.name)) return false; names.add(same); names.add(row.name); return true; }).slice(0, 9);
}
// The small line on the page of a spot, a street or a place that leads here.
export function part({ spot = null, parts = null, place = null, house = null }) {
  if (house) { const key = houseKey(house), fix = fixes.get(key); return ui.h("div", { class: "know" }, ui.h("b", {}, fix && says(fix.said) ? "You said: " + lower(inWords(fix.said, fix)) : "Do you know this building?"), ui.h("button", { class: "chip", onclick: () => ui.open({ kind: "fix", key, called: house.name === "this building" ? undefined : house.name }) }, "Change"), ui.h("small", {}, "Its name, the entrance, a photo.")); }
  const { h } = ui, fix = spot ? fixes.get(spot.id) : place ? fixes.get(keyFor(place)) : streetFix(parts), checked = fix && says(fix.said), blank = parts && !phone.corrections.has(parts[0]) && usual(parts) === null && !ui.pavedAs(parts[0]), guess = spot && spot.kind !== "own" && spot.kind !== "park";
  const to = spot ? { kind: "fix", key: spot.id } : place ? { kind: "fix", key: keyFor(place) } : { kind: "fix", parts, ...(parts.length === 1 ? { part: true } : {}) }, ask = !checked && (guess || blank);
  return h("div", { class: "know" }, h("b", {}, checked ? "Checked in " + MONTH(fix.date) : guess ? "Is this right?" : blank ? "Do you know what it is made of?" : "Wrong here?"), h("button", { class: "chip", onclick: () => open(to, ask) }, checked ? "Change" : ask ? "Check it" : "Fix it"), ask ? h("small", {}, guess ? unsure(spot) : "Nobody wrote it down, so routes guess.") : null);
}
const open = (to, ask) => ui.open(ask ? { ...to, ask: true } : to);
redraw();

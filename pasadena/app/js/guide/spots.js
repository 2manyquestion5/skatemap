// Stands in for js/guide/spots.js of the older skate app. Every spot we know, how likely it is good, and what you said about it. Your answers teach the guess.
// What the atlas does on its own: a stair that leads to a bike garage, a station or a door counts as busy with people, a long one is hardly ever a spot,
// and "it is there, but it is not a skate spot" is an answer. Whether something is there at all is learned apart from whether it is good.

import { network, slopes, spots, covers, stairs, leads, hang, after, metresBetween, trafficOn, BUSY } from "./city.js";
import * as store from "../store.js";
import { findHills } from "./finder.js";
import { smoothStreets } from "./town.js";

const clip = (x) => Math.max(0, Math.min(1, x));
const GOOD = { asphalt: 1, concrete: 1, concrete_slabs: 0.9, sealed: 0.9, rubber: 0.8, tiles: 0.65, concrete_blocks: 0.55, bricks: 0.45, blocks: 0.45, decorative: 0.45 };
// The rule that made the guess. It is kept beside every answer: change it when the numbers below change.
export const RULE = "2026-12-26";
const WALL = { kademuur: "Quay wall", "osm planter": "Planter" };
export const TYPES = { ledge: "Ledge", hill: "Hill", smooth: "Smooth street", park: "Skatepark", bench: "Bench", cover: "Covered", stairs: "Stairs", own: "Your spot" };

const named = [];
for (let i = 0; i < network.count; i++) if (network.name(i)) { const line = network.line(i); named.push([line[line.length >> 1], network.name(i)]); }
export function nameNear(at) { let best = null, least = 200; for (const [p, name] of named) { const far = metresBetween(p, at); if (far < least) { least = far; best = name; } } return best ? "Near " + best : "Somewhere in the city"; }
const trafficAt = (at) => { const near = network.nearest(at, 14); return near ? trafficOn(network, near.street) : 0; };

// ---------------------------------------------------------------- what the computer found

const found = [];
// Walls close together are one spot; the best one leads.
const walls = spots.ledges.map((one) => ({ ...one, x: { ground: GOOD[one.p] ?? 0.3, quiet: 1 - Math.max(one.road, one.use === "road" ? trafficAt(one.at) : 0), room: clip(one.space / 0.6), size: clip(one.l / 12), shape: clip(1 - Math.abs(one.h - 42) / 30), dry: one.wet ? 0 : 1 } }))
  .sort((a, b) => Object.values(b.x).reduce((s, v) => s + v) - Object.values(a.x).reduce((s, v) => s + v));
for (const one of walls) {
  const lead = found.find((other) => metresBetween(other.at, one.at) < 30); if (lead) { lead.others.push(one); continue; }
  found.push({ id: "ledge/" + one.at.join(","), kind: "ledge", what: WALL[one.t] ?? "Low wall", at: one.at, lines: [one.line], name: one.n ?? nameNear(one.at), photo: one.i, h: one.h, l: one.l, paving: one.p, wet: one.wet, others: [], x: one.x });
}
for (const one of spots.benches) if (one.back === "no") found.push({ id: "bench/" + one.at.join(","), kind: "bench", what: "Bench without a back", at: one.at, lines: [], name: one.n ?? nameNear(one.at), paving: one.p, others: [], x: { ground: GOOD[one.p] ?? 0.3, quiet: 1 - one.road, room: clip(one.space / 0.6), size: 0.15, shape: 0.6, dry: 1 } });
for (const one of findHills(network, slopes, after)) found.push({ ...one, id: "hill/" + one.at.map((v) => v.toFixed(5)).join(","), what: "Hill", lines: [one.line], name: one.name ?? nameNear(one.at), others: [],
  x: { ground: clip(1 - one.rough / 8), quiet: 1 - one.streets.reduce((s, i) => s + trafficOn(network, i), 0) / one.streets.length, room: one.name ? 0.7 : 0.2, size: clip(one.drop / 5), shape: clip(1 - Math.abs(one.top - 5) / 8), dry: 1 } });
for (const one of smoothStreets(network, after)) found.push({ ...one, id: "smooth/" + one.name, what: "Smooth street", others: [], x: { ground: clip(1 - one.rough / 6), quiet: 1 - trafficAt(one.at), room: 0.7, size: clip(one.metres / 600), shape: 0.6, dry: 1 } });
// How well a number of steps fits, and whether it is so long that hardly anybody skates it.
export const byStep = (n) => ({ shape: n < 2 ? 0.1 : n < 3 ? 0.6 : n <= 7 ? 1 : n <= 9 ? 0.8 : n <= 13 ? 0.35 : 0, long: n > 13 ? 1 : 0 });
// Stairs. Three to nine steps is what most people jump; the count is measured when no mapper counted.
for (const one of stairs) {
  if (one.under || !one.steps || one.steps > 60 || (!one.sure && one.rise > one.len * 1.1 + 0.3)) continue;
  const each = one.rise / one.steps, tall = each > 0.09 && each < 0.26 ? one.rise : null, n = one.steps;
  const more = leads[one.o] ?? {}, rails = more.rail ?? (one.rail === 1 ? "yes" : undefined);
  found.push({ id: "stairs/" + one.o, kind: "stairs", what: "Stairs", steps: n, sure: one.sure, tall, rail: one.rail, rails, ramp: more.ramp, gutter: more.gutter, lift: more.lift, to: more.to, at: one.at, lines: [one.line], stair: one.i, name: one.n ?? nameNear(one.at), paving: one.p, others: [],
    x: { ground: GOOD[one.p] ?? 0.3, quiet: 1 - Math.min(1, one.road * 1.5), room: clip(((one.land ?? 0) + (one.up ?? one.land ?? 0)) / 1.3), size: 0.6, ...byStep(n), busy: more.to ? 1 : 0, dry: 1 } });
}
// Dry places. Passages behind each other are one; bus shelters are only drawn on the map.
const DRY = { roof: "Roof", passage: "Passage under a building", tunnel: "Tunnel", covered: "Covered path" };
for (const one of covers.filter((c) => DRY[c.t] && c.m >= (c.ring ? 25 : 8)).sort((a, b) => b.m - a.m)) {
  if (found.some((other) => other.kind === "cover" && metresBetween(other.at, one.at) < 40)) continue;
  const i = network.nearest(one.at, 25)?.street, paving = one.p ?? (i === undefined ? "unknown" : after.paving(i));
  found.push({ id: "cover/" + one.o, kind: "cover", what: DRY[one.t], ring: one.ring, m: one.m, at: one.at, lines: [one.line], name: one.n ?? nameNear(one.at), paving, others: [], x: { ground: GOOD[paving] ?? 0.3, quiet: 1 - (one.hw === "service" || one.hw === "residential" ? 0.5 : i === undefined ? 0 : trafficOn(network, i)), room: one.ring ? 0.9 : 0.5, size: clip(one.m / (one.ring ? 200 : 40)), shape: 0.6, dry: 1 } });
}
// The city keeps a list of its skate places, with what stands there.
for (const one of hang.skate) found.push({ id: "park/city/" + one.at.join(","), kind: "park", what: one.parts.length > 1 ? "Skatepark with " + one.parts.length + " things to ride" : "Skatepark", at: one.at, lines: [], name: one.where.split("(")[0].split("/")[0].replace(/\s+/g, " ").replace(/[ .]+$/, ""), others: [], p: 0.97 });
for (const one of spots.skate) if (!found.some((other) => other.kind === "park" && metresBetween(other.at, one.at) < 150)) found.push({ id: "park/" + one.at.join(","), kind: "park", what: "Skatepark", at: one.at, lines: [], name: one.n ?? nameNear(one.at), others: [], p: 0.97 });

// ---------------------------------------------------------------- the guess, and learning from you

export const LOOKS = { ground: "Smooth ground", quiet: "No cars", room: "Room around it", size: "Long enough", shape: "The right height or slope", dry: "No water behind it" };
const KEYS = [...Object.keys(LOOKS), "busy", "long", "ledge", "bench", "hill", "smooth", "cover", "stairs", "one"];
// How far one answer may push each part: one kind of spot moves easily, everything together hardly.
const LOOSE = (key) => (key === "one" ? 0.03 : key in LOOKS ? 0.1 : key === "busy" ? 0.4 : 0.2);
// Where the guess starts, before you said anything.
const START = { ground: 2.2, quiet: 1.6, room: 1.6, size: 1, shape: 1.2, dry: 0.6, busy: -1.6, long: -2, ledge: 0, bench: -0.6, hill: 0.1, smooth: 0.1, cover: 0, stairs: -0.5, one: -4.9 };
// Ledges teach about ledges, hills about hills.
const FAMILY = { ledge: "ledge", bench: "ledge", hill: "hill", smooth: "smooth", cover: "cover", stairs: "stairs" };
const learned = { ledge: { ...START }, hill: { ...START }, smooth: { ...START }, cover: { ...START }, stairs: { ...START } };
export const startWeights = START, weightsFor = (kind) => learned[FAMILY[kind] ?? "ledge"];
export const said = new Map(store.read("said", []));
// A group of walls keeps the name under which you answered, also when another wall leads it after a new harvest.
const answered = new Set([...said.keys(), ...Object.keys(store.read("facts", {}))]);
for (const spot of found) if (spot.kind === "ledge" && !answered.has(spot.id)) spot.id = spot.others.map((one) => "ledge/" + one.at.join(",")).find((id) => answered.has(id)) ?? spot.id;
const numbers = (spot, x = spot.x) => KEYS.map((key) => (key === "one" || key === spot.kind ? 1 : x[key] ?? 0));
const guess = (row, weights) => 1 / (1 + Math.exp(-KEYS.reduce((s, key, k) => s + weights[key] * row[k], 0)));
// Each reason points at one thing, so a "no" teaches more than only no.
export const ANSWERS = [["good", "Good spot"], ["ground", "Bad ground"], ["room", "No room"], ["quiet", "Too busy"], ["banned", "Not allowed"], ["none", "Nothing there"], ["notspot", "Not a skate spot"]];
// Why something is not a skate spot, and which part of the guess that says something about. "Not allowed" says nothing about the place itself.
export const WHYNOT = { people: ["Busy with people", { busy: 1 }], leads: ["It leads somewhere", { busy: 1 }], cars: ["Cars", { quiet: 0 }], room: ["No room", { room: 0 }], banned: ["Not allowed", null] };
// Is it there at all? What the computer found can be wrong, for one kind more than for another. "Yes, that is right" and "Not there" teach only this. fixing.js fills "seen": id -> 1 (it is there), or minus how much it counts against the guess.
const THERE = { ledge: 0.85, bench: 0.95, hill: 0.95, smooth: 0.95, cover: 0.95, stairs: 0.95 }, SOLID = 20, there = {};
export const seen = new Map();
function learnThere() {
  const count = {}; for (const spot of found) { if (!spot.x) continue; const v = seen.get(spot.id) ?? (said.get(spot.id)?.value === "none" ? -1 : 0); if (!v) continue; const one = (count[spot.kind] ??= [0, 0]); one[v > 0 ? 0 : 1] += Math.abs(v); }
  for (const [kind, first] of Object.entries(THERE)) { const [yes, no] = count[kind] ?? [0, 0]; there[kind] = (first * SOLID + yes) / (SOLID + yes + no) / first; }
}
function learn() {
  learnThere(); for (const family of Object.keys(learned)) learnOne(family);
  for (const spot of found) { const one = said.get(spot.id); if (spot.x) spot.p = Math.min(0.97, guess(numbers(spot), weightsFor(spot.kind)) * (seen.get(spot.id) > 0 ? 1 / THERE[spot.kind] : there[spot.kind])); if (one) spot.p = one.value === "good" ? 0.98 : 0.02; }
}
function learnOne(family) {
  const rows = []; for (const spot of found) { if (FAMILY[spot.kind] !== family) continue; const one = said.get(spot.id); if (!one || !spot.x || one.value === "banned" || one.value === "none" || one.why === "banned") continue; const part = LOOKS[one.value] ? { [one.value]: 0 } : WHYNOT[one.why]?.[1]; rows.push([numbers(spot, part ? { ...spot.x, ...part } : spot.x), one.value === "good" ? 1 : 0]); }
  const weights = { ...START };
  for (let turn = 0; turn < 500; turn++) {
    const pull = KEYS.map((key) => (START[key] - weights[key]) / LOOSE(key));
    for (const [row, yes] of rows) { const off = yes - guess(row, weights); row.forEach((v, k) => { pull[k] += off * v; }); }
    KEYS.forEach((key, k) => { weights[key] += pull[k] * Math.min(LOOSE(key), 1 / (1 + rows.length)); });
  }
  learned[family] = weights;
}
learn();
export const relearn = () => learn();
export function say(spot, value, why = null) { if (value === null) said.delete(spot.id); else said.set(spot.id, { value, ...(why ? { why } : {}), date: new Date().toISOString().slice(0, 10) }); store.keep("said", [...said]); if (!value && spot.kind === "park") spot.p = 0.97; learn(); if (spot.kind === "park" && value) spot.p = value === "good" ? 0.98 : 0.02; }
export const verdict = (spot) => spot.kind === "own" ? (spot.secret ? "Yours, secret" : "Yours") : said.has(spot.id) ? (said.get(spot.id).value === "good" ? "You said good" : "You said no: " + ANSWERS.find(([id]) => id === said.get(spot.id).value)?.[1].toLowerCase()) : spot.kind === "park" ? "Skatepark" : spot.p > 0.7 ? "Looks good" : spot.p > 0.45 ? "Maybe" : "Doubtful";
// The most useful to ask: where the guess is least sure, near you, and not the same kind every time.
export const toCheck = (at, skipped) => found.filter((one) => one.x && !said.has(one.id) && !skipped.has(one.id)).map((one) => [one, (0.55 - Math.abs(one.p - 0.55)) * Math.exp(-metresBetween(one.at, at) / 1500) * (one.photo != null ? 1.5 : 1)]).sort((a, b) => b[1] - a[1]).map(([one]) => one);

// ---------------------------------------------------------------- your own spots, and those of your friends

export const OWN = ["Ledge", "Stairs", "Gap", "Rail", "Manual pad", "Bank", "Hill", "Flat ground", "Skatepark", "Toilet", "Water tap", "Place to sit", "Dry place", "Something else"];
const number = (v, most) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= most;
const tidy = (one) => (Array.isArray(one?.at) && number(one.at[0], 180) && number(one.at[1], 85) ? { id: String(one.id ?? "own/" + one.at.join(",")).slice(0, 80), kind: "own", what: OWN.includes(one.what) ? one.what : "Something else", at: [+one.at[0].toFixed(6), +one.at[1].toFixed(6)], name: String(one.name || nameNear(one.at)).slice(0, 80), note: String(one.note ?? "").slice(0, 600), secret: !!one.secret, from: one.from ? String(one.from).slice(0, 80) : null, lines: [], others: [], p: 0.99 } : null);
export let own = store.read("own", []).map(tidy).filter(Boolean);
const saveOwn = () => store.keep("own", own.map(({ id, what, at, name, note, secret, from }) => ({ id, what, at, name, note, secret, from })));
export function addOwn(one) { const spot = tidy({ ...one, id: undefined }); if (!spot) return null; own = [...own.filter((other) => other.id !== spot.id), spot]; saveOwn(); return spot; }
export function removeOwn(id) { own = own.filter((one) => one.id !== id); saveOwn(); }
export const isNeed = (one) => one.kind === "own" && ["Toilet", "Water tap", "Place to sit", "Dry place"].includes(one.what);
export const all = () => [...own, ...found];

// A link with the spot inside. No server knows about it: only who has the link.
export const linkTo = (spot) => location.href.split("#")[0] + "#spot=" + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ at: spot.at, what: spot.kind === "own" ? spot.what : { hill: "Hill", smooth: "Flat ground", park: "Skatepark" }[spot.kind] ?? "Ledge", name: spot.name, note: spot.note ?? "" })))));
export function fromLink(hash) { const text = hash.match(/^#spot=(.+)$/)?.[1]; if (!text) return null; try { return tidy(JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(text)))))); } catch { return null; } }
// Coordinates, or a long Google Maps link: [lng, lat].
export function placeIn(text) {
  const found = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? text.match(/[@=](-?\d+\.\d+),\s*\+?(-?\d+\.\d+)/) ?? text.match(/^\s*(-?\d{1,2}\.\d{3,})[\s,;]+(-?\d{1,3}\.\d{3,})\s*$/);
  return found && Math.abs(+found[1]) <= 85 && Math.abs(+found[2]) <= 180 ? [+found[2], +found[1]] : null;
}
// A list from Google My Maps (KML), a GPS app (GPX) or another map (GeoJSON).
export function readList(text, name) {
  const list = [], add = (lng, lat, title, note) => list.push({ at: [+lng, +lat], name: title?.trim(), note: note?.replace(/<[^>]*>/g, " ").trim(), what: OWN.find((one) => (title + " " + note).toLowerCase().includes(one.toLowerCase())), from: name });
  if (/^\s*[{[]/.test(text)) { const data = JSON.parse(text); for (const { geometry: g, properties: p } of data.features ?? []) if (g?.type === "Point" && !p?.ref) add(g.coordinates[0], g.coordinates[1], String(p?.name ?? p?.title ?? ""), String(p?.note ?? p?.description ?? "")); }
  else {
    const page = new DOMParser().parseFromString(text, "text/xml"), say = (one, tag) => one.getElementsByTagName(tag)[0]?.textContent ?? "";
    if (page.querySelector("parsererror")) throw new Error("This file can’t be read. Use KML, GPX or GeoJSON.");
    for (const one of page.getElementsByTagName("Placemark")) { const p = one.getElementsByTagName("Point")[0]; if (p) { const [lng, lat] = say(p, "coordinates").trim().split(","); add(lng, lat, say(one, "name"), say(one, "description")); } }
    for (const one of page.getElementsByTagName("wpt")) add(one.getAttribute("lon"), one.getAttribute("lat"), say(one, "name"), say(one, "desc"));
  }
  return list.slice(0, 2000).map((one) => addOwn(one)).filter(Boolean).length;
}
export const shareable = (words = () => "") => ({ type: "FeatureCollection", features: [...own.filter((one) => !one.secret), ...found.filter((one) => said.get(one.id)?.value === "good")].map((one) => ({ type: "Feature", properties: { name: one.name, what: one.what, note: [one.note, one.kind === "own" ? words(one.id) : ""].filter(Boolean).join(". ") }, geometry: { type: "Point", coordinates: one.at } })) });

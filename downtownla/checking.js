// "Is this right?": which guesses are worth a look, a round past some of them, and stops to check on your way.
// Quiet: it never says how much is left to do, and skipping is always fine. Answering happens on the page of fixing.js.
import * as store from "./app/js/store.js";
import * as known from "./app/js/guide/spots.js";
import * as phone from "./app/js/guide/city.js";
import * as you from "./app/js/guide/you.js";
import { distance } from "./app/js/routes.js";
import { MODES } from "./app/js/preferences.js";
import * as W from "./world.js";
import { goal } from "./engine.js";
import * as whole from "./whole.js";
import * as journey from "./journey.js";
import { nearWay } from "./along.js";
import { bestOrder, spotOf } from "./trip.js";
import * as fixing from "./fixing.js";

const { CITY, toMap, toEarth } = W, { network } = phone, size = Math.hypot; let ui = null;
export const WHY = "Some of this map is a guess. If you know a place, you can fix it.", STAY = 2;      // minutes at a stop to check
// What you skipped stays away for this city, until you clear it. That is all we remember of it.
const skipped = new Set(store.read("atlas-skipped", [])), skip = (key) => { skipped.add(key); store.keep("atlas-skipped", [...skipped]); };

// ================================================================ the questions

const NO = new Set(["service", "steps", "motorway", "trunk", "track", "bridleway", "path"]), middles = [];
for (let i = 0; i < network.count; i++) { if (NO.has(network.kind(i)) || network.length[i] < 40) continue; const line = network.line(i), a = line[(line.length - 1) >> 1], b = line[line.length >> 1], [x, z] = toMap((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (W.inside(x, z)) middles.push([i, x, z]); }
const open = (i) => phone.after.state[i] === 0 && !phone.corrections.has(i) && !ui.paved(i), REACH = 380;
// The pieces of one street around here of which nobody knows the paving.
const around = (i, x, z) => { const parts = whole.streetOf(i).filter((k) => open(k) && network.length[k] > 8 && ((line) => { const [a, b] = toMap(...line[line.length >> 1]); return size(a - x, b - z) < REACH; })(network.line(k))); return [i, ...parts.filter((k) => k !== i)]; };
const streetKey = (x, z) => "s/" + toEarth(x, z).map((v) => v.toFixed(5)).join(",");
const CALLED = { ledge: "Low wall", bench: "Bench", hill: "Hill", smooth: "Smooth street", cover: "Covered place", stairs: "Stairs" };
// guessed: pieces that your route now counts on. They help you first.
export function questions(x, z, { reach = 1600, most = 8, guessed = null, wide = 900 } = {}) {
  const out = []; for (const s of known.all()) {
    const fix = fixing.fixes.get(s.id), old = fixing.isOld(fix); if (!s.x || fixing.isGone(s) || skipped.has(s.id) || (fix && Object.keys(fix.said).length && !old) || (known.said.has(s.id) && !old)) continue; const [a, b] = toMap(...s.at), d = size(a - x, b - z); if (d > reach || !W.inside(a, b)) continue;
    out.push({ key: s.id, sort: s.kind, x: a, z: b, d, title: s.what ?? CALLED[s.kind], place: s.name, says: old ? "You checked this long ago" : fixing.thinks(s), score: (0.6 - Math.abs(s.p - 0.5)) * Math.exp(-d / wide) });
  }
  const had = new Set(); for (const [i, a, b] of middles.map((m) => [...m, size(m[1] - x, m[2] - z)]).filter((m) => m[3] < reach).sort((m, n) => m[3] - n[3])) {
    const odd = fixing.felt(i); if (!odd && !open(i)) continue; const d = size(a - x, b - z), name = network.name(i), key = streetKey(a, b); if (skipped.has(key) || name && had.has(name)) continue; if (name) had.add(name);
    out.push({ key, sort: "street", x: a, z: b, d, title: name ?? ui.streetWord(network.kind(i)), place: name ? ui.streetWord(network.kind(i)) : known.nameNear(toEarth(a, b)), says: odd ? "It felt " + odd + " than what you said" : "Nobody wrote down what it is made of", score: (name ? 0.55 : 0.3) * Math.exp(-d / wide) * (odd || guessed?.has(i) ? 1.8 : 1) }); if (had.size > 40) break;
  }
  // The best ones, but not the same kind every time.
  out.sort((a, b) => b.score - a.score); const picked = [], many = new Map(); while (picked.length < most && out.length) { const k = out.reduce((best, one, n) => { const v = one.score / (1 + (many.get(one.sort) ?? 0)); return v > best[1] ? [n, v] : best; }, [0, -1])[0], [one] = out.splice(k, 1); many.set(one.sort, (many.get(one.sort) ?? 0) + 1); picked.push(one); } return picked;
}
// The page that belongs to a key, also when the key comes out of a trip that was kept.
export function pageOf(key) { if (!key.startsWith("s/")) return { kind: "fix", key, ask: true }; const [lng, lat] = key.slice(2).split(",").map(Number), near = network.nearest([lng, lat], 25); if (!near) return null; return { kind: "fix", parts: around(near.street, ...toMap(lng, lat)), ask: true, from: key }; }
const row = (q, more = null) => { const { h } = ui; return h("div", { class: "plus" }, h("button", { class: "item", onclick: () => look(q) }, h("b", {}, q.title), h("em", {}, distance(q.d)), h("small", {}, (q.sort === "street" ? "" : q.place + ". ") + q.says)), more); };
function look(q, over = false) { ui.fly({ x: q.x, z: q.z, far: q.sort === "street" ? 340 : 110, tilt: 1.2 }); ui.open({ ...pageOf(q.key), from: q.key, ...(over ? { over: true } : {}) }); }

// In Add, below what you see yourself: one or two close by.
export function reportPart() { if (ui.riding()) return null; const { h } = ui, at = ui.me() ?? goal, some = questions(at.x, at.z, { most: 2, reach: 1200 }); return some.length ? h("section", {}, h("h2", {}, "Is this right?"), h("p", { class: "soft" }, WHY), h("div", {}, some.map((q) => row(q))), h("button", { class: "chip in", onclick: () => ui.open({ kind: "check" }) }, "Show me more to check")) : null; }
// Below a question: the next one, or not this one.
export function next(page) { const { h } = ui, key = page.from ?? page.key, go = () => { if (ui.riding()) return ui.open(null); const at = ui.me() ?? goal, one = questions(at.x, at.z, { most: 2 }).find((q) => q.key !== key); if (one) { ui.open(null); look(one); } else ui.open({ kind: "check" }); };
  return h("div", { class: "row two" }, h("button", { class: "quiet", onclick: () => { skip(key); go(); } }, "I don’t know"), h("button", { class: "quiet", onclick: go }, ui.riding() ? "Ride on" : "Another one")); }

function check() {
  const { h } = ui, at = ui.me() ?? goal, some = questions(at.x, at.z), rounds = [20, 45, 90]; ui.pins(some.map((q) => ({ x: q.x, z: q.z, name: q.title, colour: "#2a2cff", check: q.key })));
  return [h("div", {}, h("h1", {}, "Is this right?"), h("p", { class: "soft" }, WHY)), some.length ? h("div", {}, some.map((q) => row(q, h("button", { class: "off", "aria-label": "Skip " + q.title, onclick: () => { skip(q.key); ui.render(); } }, "×")))) : h("p", {}, "Nothing close by that we doubt. Move the map and look somewhere else."),
    some.length > 1 ? h("section", {}, h("h2", {}, "Go past some of them"), h("p", { class: "soft" }, "A round from " + (ui.me() ? "where you are" : "the middle of your screen") + " and back, on what you ride. I have"), h("div", { class: "chips" }, rounds.map((n) => h("button", { class: "chip", onclick: () => round(n) }, n + " minutes")))) : null,
    skipped.size ? h("button", { class: "chip in", onclick: () => { skipped.clear(); store.keep("atlas-skipped", []); ui.render(); } }, "Also show what I skipped") : null, fixing.mine().length ? h("button", { class: "chip in", onclick: () => ui.open({ kind: "fixes" }) }, "What you fixed") : null, h("p", { class: "soft" }, "What we do not doubt, or do not know at all, is not here. Your answers stay in this browser.")];
}

// ================================================================ a round: past four or five questions and back, within the time you have

const stopOf = (q) => ({ x: q.x, z: q.z, name: (q.sort === "street" ? "" : q.title + ", ") + (q.sort === "street" ? q.title : q.place.replace(/^Near /, "near ")), check: q.key, stay: STAY });
function round(minutes) {
  ui.say("Looking for a round…"); setTimeout(() => {
    const me = ui.me(), at = me ?? goal, start = { x: at.x, z: at.z, name: me ? "where you are" : "the middle of your screen", ...(me ? { me: true } : {}) }, pace = ui.pace(), speed = MODES[you.mode()].speed, secs = minutes * 60, reach = Math.min(6000, speed * secs * 0.33), pool = questions(at.x, at.z, { reach, most: 24, wide: Math.max(900, reach) });
    const crow = (a, b) => (size(a.x - b.x, a.z - b.z) * 1.35 * pace) / speed, real = (a, b) => (journey.legOf(a, b)?.seconds ?? Infinity) * pace, cost = (list, of) => list.reduce((s, p, k) => s + (k ? of(list[k - 1], p) : 0), 0) + (list.length - 2) * STAY * 60;
    // First as the crow flies, then with the real streets, and what does not fit goes out again. apart: how much it matters that they are not all in one street.
    const tryOut = (apart) => {
      const ring = [start, start], all = []; while (all.length < 5) { let best = null; for (const q of pool) { if (all.includes(q)) continue; const far = Math.min(...ring.map((p) => size(p.x - q.x, p.z - q.z))); for (let k = 1; k < ring.length; k++) { const t = cost([...ring.slice(0, k), q, ...ring.slice(k)], crow), worth = q.score + (apart * far) / reach - t / secs; if (t < secs * 0.9 && (!best || worth > best.worth)) best = { worth, k, q }; } } if (!best) break; ring.splice(best.k, 0, best.q); all.push(best.q); }
      let list = bestOrder(ring, crow); while (list.length > 2 && cost(list, real) > secs) { const drop = list.slice(1, -1).map((q) => [cost(list.filter((one) => one !== q), real), q]).sort((a, b) => a[0] - b[0])[0][1]; list = list.filter((q) => q !== drop); } return list;
    };
    // Four or five things count most, and then the round that uses more of the time you have.
    const list = [0, 0.5, 1, 2].map((apart) => tryOut(apart)).map((one) => [Math.min(4, one.length - 2), one.length > 2 ? cost(one, real) : 0, one]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0][2];
    if (list.length < 3) return ui.say("There is nothing to check that fits in " + minutes + " minutes from here."); const n = list.length - 2;
    journey.book.change("a new trip", () => ({ stops: [spotOf(start), ...list.slice(1, -1).map((q) => spotOf(stopOf(q))), spotOf({ x: start.x, z: start.z, name: "back where you started" })], when: { kind: "now" }, by: "ride", bike: null })); ui.openTrip(); ui.say("A round past " + n + (n === 1 ? " thing" : " things") + " to check, about " + Math.round(cost(list, real) / 60) + " minutes with " + STAY + " minutes at each.", ["Undo", journey.back]);
  }, 30);
}

// ================================================================ stops to check, along a route that you have already

let chosen = new Set(), found = null, foundFor = "";
const routeKey = () => { const { trip } = journey; return trip?.mine ? JSON.stringify(trip.stops.map((s) => [s.x, s.z])) + journey.wishes() + fixing.fixes.size + skipped.size : ""; };
function onWay() {
  const base = journey.ahead(); if (!base || journey.byTransit()) return []; const key = routeKey(); if (foundFor === key) return found; foundFor = key; chosen = new Set();
  const line = base.line, guessed = new Set(base.segments.filter((g) => g.open).map((g) => g.street)), all = new Map(), step = Math.max(1, Math.floor(line.length / 14)); for (let k = 0; k < line.length; k += step) for (const q of questions(...line[k], { reach: 420, most: 5, guessed })) if (!all.has(q.key)) all.set(q.key, q);
  const near = nearWay([...all.values()].map((q) => ({ ...q, name: q.title + q.key })), base.feet, base.list, 420).slice(0, 14);
  found = near.map((one) => ({ ...one, cost: journey.withStop(base, stopOf(one.p), one.leg), d: alongOf(base.parts[one.leg], one.p) })).filter((one) => one.cost && one.cost.seconds * ui.pace() < 420).sort((a, b) => a.cost.seconds - b.cost.seconds).slice(0, 7).sort((a, b) => a.leg - b.leg || a.d - b.d); return found;
}
const alongOf = (line, p) => { let run = 0, best = [Infinity, 0]; for (let k = 1; k < line.length; k++) { const [a, b] = line[k - 1], dx = line[k][0] - a, dz = line[k][1] - b, l = size(dx, dz) || 1, t = Math.max(0, Math.min(1, ((p.x - a) * dx + (p.z - b) * dz) / (l * l))), off = size(a + dx * t - p.x, b + dz * t - p.z); if (off < best[0]) best = [off, run + l * t]; run += l; } return best[1]; };
// What all the chosen ones cost together, riding and the time you stand there.
function sum(some) { const base = journey.ahead(), pace = ui.pace(); let seconds = some.length * STAY * 60; for (const leg of new Set(some.map((one) => one.leg))) { const list = [base.list[leg], ...some.filter((one) => one.leg === leg).map((one) => one.p), base.list[leg + 1]]; for (let k = 1; k < list.length; k++) seconds += (journey.legOf(list[k - 1], list[k])?.seconds ?? 0) * pace; seconds -= (journey.legOf(list[0], list.at(-1))?.seconds ?? 0) * pace; } return Math.max(0, seconds); }
const plus = (seconds) => (seconds < 45 ? "no extra time" : "+" + Math.max(1, Math.round(seconds / 60)) + " min"), many = (n) => n + (n === 1 ? " thing" : " things");
// One line in On the way. It is worked out after the page is there, so that the page does not wait for it.
export function addPart() {
  const { h } = ui, box = h("section", {}); if (ui.riding() || journey.byTransit()) return null;
  setTimeout(() => { if (!box.isConnected || !journey.trip?.mine) return; const some = onWay(); if (!some.length) return; const few = some.filter((one) => one.cost.seconds * ui.pace() < 150).slice(0, 3), first = few.length ? few : some.slice(0, 1); box.append(h("button", { class: "item", onclick: () => { chosen = new Set(first.map((one) => one.p.key)); ui.open({ kind: "onway" }); } }, h("b", {}, "Things to check"), h("em", {}, plus(sum(first))), h("small", {}, first.length + " on your way. " + WHY))); }, 60); return box;
}
function onway() {
  const { h } = ui, some = journey.trip?.mine ? onWay() : []; if (!some.length) return [h("h1", {}, "Things to check"), h("p", {}, "Nothing on this route that we doubt.")]; const picked = some.filter((one) => chosen.has(one.p.key)), extra = sum(picked);
  ui.pins(some.map((one) => ({ x: one.p.x, z: one.p.z, name: one.p.title, colour: chosen.has(one.p.key) ? "#2a2cff" : "#7d8592", check: one.p.key })));
  return [h("div", {}, h("h1", {}, "Things to check"), h("p", { class: "soft" }, WHY + " Choose what you want to stop for. While you ride you can still skip each one.")),
    h("div", {}, some.map((one) => h("label", { class: "tick onway" }, h("input", { type: "checkbox", checked: chosen.has(one.p.key), onchange: (e) => { if (e.target.checked) chosen.add(one.p.key); else chosen.delete(one.p.key); ui.render(); } }), h("span", {}, h("b", {}, one.p.title), h("small", {}, one.p.says)), h("em", {}, plus(one.cost.seconds * ui.pace()))))),
    h("button", { class: "main", disabled: !picked.length, onclick: () => { const { trip } = journey, base = journey.ahead(); journey.book.change("a stop", (now) => { for (const one of picked) { const after = base.list[one.leg + 1], k = now.stops.findIndex((s) => s.x === after.x && s.z === after.z && !s.had); now.stops.splice(k < 1 ? now.stops.length - 1 : k, 0, spotOf(stopOf(one.p))); } }); if (trip) ui.openTrip(); } }, picked.length ? "Add " + many(picked.length) + ", " + plus(extra) : "Choose something"), h("p", { class: "soft" }, "With " + STAY + " minutes at each stop.")];
}

// ================================================================ on your way: on which side to look, and the question when you are there

let told = new Set(); export const begin = () => { told = new Set(); };
const nextStop = () => journey.trip?.stops.slice(1).find((s) => !s.had && !s.via) ?? null;
export const checkAhead = () => { const s = nextStop(); return s?.check ? s : null; };
export function sideOf(x, z, heading, to) { const dx = to.x - x, dz = to.z - z, d = size(dx, dz); if (d < 6 || !heading) return "right here"; const ahead = (dx * heading[0] + dz * heading[1]) / d, right = (dz * heading[0] - dx * heading[1]) / d; return ahead > 0.92 ? "straight ahead" : ahead < -0.92 ? "behind you" : right > 0 ? "on your right" : "on your left"; }
// Called for every new place while you ride.
export function passing(x, z, heading) {
  for (const s of journey.trip?.stops ?? []) { if (!s.check || told.has(s.check)) continue; const d = size(s.x - x, s.z - z); if (d > 45) continue; const page = pageOf(s.check); if (!page) continue; told.add(s.check);
    const street = !!page.parts, text = street ? "What is " + s.name + " made of here?" : "Look " + sideOf(x, z, heading, s) + ": " + s.name + ". Is it right?"; ui.say(text, ["Check it", () => ui.open({ ...page, from: s.check, over: true })]); ui.speak(text); return; }
}

export function setup(given) { ui = given; Object.assign(ui.PAGES, { check, onway }); }
export const openCheck = (key, over = false) => { const page = pageOf(key); if (page) ui.open({ ...page, from: key, ...(over ? { over: true } : {}) }); };

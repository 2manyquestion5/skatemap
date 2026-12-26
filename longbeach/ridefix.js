// One ride: what it was, where the map is not sure where you were, and putting it right. Your recording is never changed (ridedata.js).
import * as phone from "./app/js/guide/city.js";
import * as store from "./app/js/store.js";
import * as you from "./app/js/guide/you.js";
import { GEAR_KINDS, setupOf } from "./app/js/gear.js";
import { rideMetres, pieces } from "./app/js/ride.js";
import { distance } from "./app/js/routes.js";
import * as W from "./world.js";
import { groundAt, goal, eye } from "./engine.js";
import * as data from "./ridedata.js";

const { network, metresBetween } = phone, { toMap, toEarth } = W, size = Math.hypot, SHORT = 40; let ui = null;
const NAMES = { path: "The bike path", foot: "The sidewalk or footpath", road: "The road", walk: "The sidewalk" }, COLOURS = { path: "#e8590c", foot: "#2a2cff", road: "#0d7f3e", walk: "#2a2cff" };
const classOf = (i) => { const kind = network.kind(i); return kind === "cycleway" ? "path" : ["footway", "pedestrian", "path", "steps", "bridleway", "track"].includes(kind) ? "foot" : kind === "motorway" || kind === "trunk" ? null : "road"; };
const at = (p) => [p.lng, p.lat];

// ================================================================ where the map is not sure

// Which way a street goes at a place on it, as a line without a direction.
function wayOf(i, spot) { const line = network.line(i), [x, z] = toMap(...spot); let best = [Infinity, null]; for (let k = 1; k < line.length; k++) { const a = toMap(...line[k - 1]), b = toMap(...line[k]), dx = b[0] - a[0], dz = b[1] - a[1], l = size(dx, dz); if (!l) continue; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l))), off = size(a[0] + dx * t - x, a[1] + dz * t - z); if (off < best[0]) best = [off, [dx / l, dz / l]]; } return best[1]; }
const HAS_WALK = new Set(["both", "left", "right", "one", "yes"]), found = new Map();
// Runs where two kinds of line lie next to each other, closer together than GPS can tell: { from, to, options: [...], metres, name }
export function doubts(ride) {
  const edit = data.raw(ride.id), key = ride.id + "/" + ride.points.length + "/" + JSON.stringify([edit?.moved, edit?.places, edit?.gear?.id]); if (found.has(key)) return found.get(key);
  const fixed = data.asFixed(ride), pts = fixed.points, foot = phone.onFoot(fixed), bike = fixed.mode === "bike", out = [], sure = (n) => edit?.moved?.[n]?.[2] || (edit?.places ?? []).some((one) => n >= one.from && n <= one.to); let run = null, unknown = 0;
  const shut = () => { if (run && run.metres >= (run.options.includes("walk") ? 120 : SHORT)) out.push(run); run = null; };
  for (let n = 1; n < pts.length; n++) {
    const a = pts[n - 1], b = pts[n], step = metresBetween(at(a), at(b)); if (step > 100 || sure(n) || sure(n - 1)) { shut(); continue; }
    const reach = Math.max(7, Math.min(18, (b.accuracy ?? 8) + 3)), before = pts[Math.max(0, n - 3)], [ax, az] = toMap(...at(before)), [bx, bz] = toMap(...at(b)), l = size(bx - ax, bz - az), near = {};
    if (l < 1.5) { if (run) run.to = n; continue; }
    for (const kind of ["path", "foot", "road"]) { const one = network.nearest(at(b), reach, (i) => classOf(i) === kind); if (!one) continue; const way = wayOf(one.street, one.point); if (way && Math.abs(way[0] * (bx - ax) + way[1] * (bz - az)) / l > 0.86) near[kind] = one; }
    let options = Object.keys(near); if (options.length === 1 && near.road && !bike) { const word = network.fact("sidewalk", near.road.street); if (HAS_WALK.has(word)) options = ["road", "walk"]; else if (word === null || word === undefined) unknown += step; }
    // On foot you were hardly ever on the road, so that is no question.
    if (foot) options = options.filter((one) => one !== "road"); if (options.length < 2) { shut(); continue; }
    const key1 = options.join(); if (run && run.key !== key1) { run.odd += step; if (run.odd > 25) shut(); else { run.to = n; run.metres += step; continue; } }
    if (!run) run = { from: n - 1, to: n, key: key1, options, metres: 0, odd: 0, name: null }; run.to = n; run.metres += step; run.name ??= network.name((near.road ?? near.path ?? near.foot).street);
  }
  shut(); const got = out.sort((a, b) => b.metres - a.metres); got.unknown = unknown; found.clear(); found.set(key, got); return got;
}
// Every point of a run on the closest line of that kind. Where that kind of line is not there for a moment, the point stays.
const along = (points, { from, to }, kind) => { const out = {}; for (let n = from; n <= to; n++) { const p = points[n], one = network.nearest(at(p), 25, (i) => classOf(i) === kind); out[n] = one ? one.point : at(p); } return out; };

// ================================================================ changing something, and undo

let page = null, picked = null, moving = null;
const rideOf = (id) => phone.rides.find((one) => one.id === id);
function change(ride, act, text) { const was = data.raw(ride.id), edit = data.editOf(ride); act(edit); data.put(ride.id, edit); after(ride); ui.say(text, ["Undo", () => { data.put(ride.id, was); after(ride); ui.render(); }]); ui.render(); }
let later = 0; function after(ride) { clearTimeout(later); found.clear(); draw(ride); later = setTimeout(() => { phone.learn(); ui.learned(); }, 60); }
const asLine = (points, from, to) => points.slice(from, to + 1).map((p) => toMap(...at(p)));
export function draw(ride) {
  if (!ride) { W.lines("ridden", null); W.lines("ride-was", null); W.lines("ride-a", null); W.lines("ride-b", null); W.lines("ride-c", null); return; }
  const fixed = data.asFixed(ride), wide = Math.max(1.2, Math.min(6, eye.far / 170)); const drawn = picked ? [fixed.points.slice(0, picked.from + 1), fixed.points.slice(picked.to)].filter((some) => some.length > 1).flatMap((points) => pieces({ ...fixed, points }).ridden) : pieces(fixed).ridden;
  W.lines("ridden", drawn.map((line) => line.map((q) => toMap(...q))), "#ffc52e", wide, 0.9);
  const moved = Object.keys(data.raw(ride.id)?.moved ?? {}).length; W.lines("ride-was", moved ? pieces(ride).ridden.map((line) => line.map((q) => toMap(...q))) : null, "#7d8592", wide * 0.4, 0.6);
  ["ride-a", "ride-b", "ride-c"].forEach((name, k) => { const kind = picked?.options[k]; W.lines(name, kind ? [lineOf(fixed.points, picked, kind)] : null, COLOURS[kind] ?? "#000", Math.max(1, wide * 0.7), 0.95); });
}
// A sidewalk without its own line is drawn a bit beside the road, only so that you can tap it.
function lineOf(points, one, kind) {
  if (kind !== "walk") { const to = along(points, one, kind); return Object.keys(to).map(Number).sort((a, b) => a - b).map((n) => toMap(...to[n])); }
  const road = lineOf(points, one, "road"), [px, pz] = toMap(...at(points[(one.from + one.to) >> 1])), k = road.length >> 1, a = road[Math.max(0, k - 2)], b = road[Math.min(road.length - 1, k + 2)], side = Math.sign((b[0] - a[0]) * (pz - a[1]) - (b[1] - a[1]) * (px - a[0])) || 1;
  return road.map((p, n) => { const c = road[Math.max(0, n - 1)], d = road[Math.min(road.length - 1, n + 1)], l = size(d[0] - c[0], d[1] - c[1]) || 1; return [p[0] - ((d[1] - c[1]) / l) * 5 * side, p[1] + ((d[0] - c[0]) / l) * 5 * side]; });
}
function answer(ride, one, kind) {
  picked = null; const points = data.asFixed(ride).points, to = along(points, one, kind === "walk" ? "road" : kind);
  change(ride, (edit) => { if (kind === "walk") (edit.places ??= []).push({ from: one.from, to: one.to, place: "sidewalk" }); else for (const n in to) edit.moved[n] = [...to[n].map((v) => Math.round(v * 1e7) / 1e7), 1]; }, "Saved: " + NAMES[kind].toLowerCase() + "." + (kind === "walk" ? " What it felt like there no longer counts for the road." : ""));
}
const SAME = (points, one) => { const mid = points[(one.from + one.to) >> 1], [x, z] = toMap(...at(mid)); ui.fly({ x, z, far: Math.max(110, Math.min(700, one.metres * (innerWidth < 641 ? 2.4 : 1.6))), tilt: 1.3 }); };
// A tap on the map while both lines are lit. True when it was for us.
export function tapped(px, py) {
  if (page?.kind !== "ride" || !picked) return false; const ride = rideOf(page.id), g = groundAt(px, py); if (!ride || !g) return false; const points = data.asFixed(ride).points;
  const near = picked.options.map((kind) => [Math.min(...segments(lineOf(points, picked, kind)).map(([a, b]) => offOf(g.x, g.z, a, b))), kind]).sort((a, b) => a[0] - b[0])[0]; if (near[0] > Math.max(6, eye.far / 22)) return false; answer(ride, picked, near[1]); return true;
}
const segments = (line) => line.slice(1).map((b, k) => [line[k], b]), offOf = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); return size(a[0] + dx * t - x, a[1] + dz * t - z); };

// ================================================================ dragging your line

// Dots about as far apart as a finger needs. Points in between come along.
let dots = [], spread = 4;
export function handles() {
  if (page?.kind !== "ride" || !page.move || picked) return []; const ride = rideOf(page.id); if (!ride) return []; const points = moving?.points ?? data.asFixed(ride).points, room = Math.max(4, eye.far / (innerWidth < 641 ? 20 : 11)), out = []; let last = null, count = 0, sum = 0;
  points.forEach((p, n) => { const [x, z] = toMap(...at(p)); if (size(x - goal.x, z - goal.z) > eye.far * 1.3) return; if (last && size(x - last.x, z - last.z) < room && n !== moving?.n) return; if (last) { sum += n - last.n; count++; } last = { x, z, n }; out.push(last); }); dots = out.slice(0, 140); if (!moving) spread = Math.max(4, count ? Math.round(sum / count) : 4); return dots;
}
export function grab(px, py, touch, project) {
  if (page?.kind !== "ride" || !page.move) return null; const ride = rideOf(page.id), reach = touch ? 30 : 16, near = dots.map((one) => { const s = project(one.x, W.height(one.x, one.z) + 0.6, one.z); return [s ? size(s[0] - px, s[1] - py) : 999, one]; }).sort((a, b) => a[0] - b[0])[0]; if (!ride || !near || near[0] > reach) return null;
  const { n } = near[1], from = groundAt(px, py), first = data.asFixed(ride).points; if (!from) return null; let to = null; moving = { n, points: first };
  const shift = (dx, dz) => { const out = {}; for (let k = Math.max(0, n - spread); k <= Math.min(first.length - 1, n + spread); k++) { const part = 0.5 + 0.5 * Math.cos((Math.PI * (k - n)) / (spread + 1)), [x, z] = toMap(...at(first[k])); out[k] = toEarth(x + dx * part, z + dz * part).map((v) => Math.round(v * 1e7) / 1e7); } return out; };
  return { move(x, y) { const g = groundAt(x, y); if (!g || size(x - px, y - py) < 4 && !to) return; to = shift(g.x - from.x, g.z - from.z); moving.points = first.map((p, k) => (to[k] ? { ...p, lng: to[k][0], lat: to[k][1] } : p)); W.lines("ridden", [asLine(moving.points, 0, moving.points.length - 1)], "#ffc52e", Math.max(1.2, Math.min(6, eye.far / 170)), 0.9); ui.moved(); },
    up() { moving = null; if (!to) return draw(ride); change(ride, (edit) => { for (const k in to) edit.moved[k] = [...to[k], +k === n || edit.moved[k]?.[2] ? 1 : 0]; }, "Moved. Your recording stays as it was."); } };
}

// ================================================================ the page

const dayOf = (ride) => new Date(ride.started).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
export const saysDoubts = (ride) => { const n = inHere(ride) ? doubts(ride).length : 0; return n ? n + (n === 1 ? " place" : " places") + " I am not sure about" : null; };
export const inHere = (ride) => ride.points.some((p) => W.inside(...toMap(...at(p))));
export const leave = () => { if (!page) return; page = null; picked = null; moving = null; draw(null); ui.moved(); };
const WHERE = ["front left pocket", "front right pocket", "back left pocket", "back right pocket", "jacket", "bag", "hand", "on the board", "on the bars"], upper = (s) => s[0].toUpperCase() + s.slice(1);
export function setup(given) {
  ui = given; const { h, PAGES } = ui, chips = (list, now, act) => h("div", { class: "chips" }, list.map(([id, name]) => h("button", { class: "chip", "aria-pressed": String(now === id), onclick: () => act(now === id ? null : id) }, name)));
  PAGES.ride = (p) => {
    const ride = rideOf(p.id); if (!ride) return [h("p", {}, "This journey is not here any more.")]; const isNew = page?.id !== p.id; if (page !== p) { if (isNew) picked = null; page = p; } const fixed = data.asFixed(ride), here = inHere(ride), unsure = here && !p.fresh ? doubts(ride) : [], edit = data.raw(ride.id), points = fixed.points, now = you.gears.find((g) => g.id === fixed.gear);
    if (picked) picked = unsure.find((one) => one.from === picked.from && one.to === picked.to) ?? null; draw(ride);
    if (isNew && here) { const l = points.map((q) => toMap(...at(q))), mid = [0, 1].map((k) => (Math.min(...l.map((q) => q[k])) + Math.max(...l.map((q) => q[k]))) / 2), wide = Math.max(...[0, 1].map((k) => Math.max(...l.map((q) => q[k])) - Math.min(...l.map((q) => q[k])))); setTimeout(() => ui.fly({ x: mid[0], z: mid[1], far: Math.max(260, Math.min(9000, wide * (innerWidth < 641 ? 2.6 : 1.5))) }), 0); }
    if (p.fresh) return ui.finished(ride, p);
    const pick = (one) => { picked = one; p.move = false; draw(ride); SAME(points, one); ui.render(); };
    if (picked) return [h("div", {}, h("h1", {}, "Where were you here?"), h("p", { class: "soft" }, [picked.name, distance(picked.metres), "The lines are so close together that GPS cannot tell"].filter(Boolean).join(". ") + ".")), h("p", {}, "Tap the right line on the map, or here."), h("div", { class: "lanes" }, picked.options.map((kind) => h("button", { class: "quiet", onclick: () => answer(ride, picked, kind) }, h("i", { style: "background:" + COLOURS[kind] }), NAMES[kind]))), picked.options.includes("walk") ? h("p", { class: "soft" }, "This sidewalk has no line of its own on the map, so its line is drawn beside the road.") : null, h("button", { class: "quiet", onclick: () => { picked = null; draw(ride); ui.render(); } }, "I don’t know")];
    const set = (field, value, text) => change(ride, (e) => { if (value === null) delete e.about[field]; else e.about[field] = value; e.parts = e.parts.filter((one) => one.field !== field); }, text), kind = fixed.setup?.kind ?? now?.kind, board = GEAR_KINDS[kind]?.mode === "skate" && !["scooter"].includes(kind);
    const past = ui.passed(points);
    const more = ui.about(ride, p), last = more.find((one) => one.last)?.last ?? null;
    return [h("div", {}, h("h1", {}, ui.named(ride) ?? dayOf(ride)), h("p", { class: "soft" }, [ui.named(ride) ? dayOf(ride) : null, distance(rideMetres(fixed)), ui.rideOn(fixed), edit ? "corrected by you" : null].filter(Boolean).join(", "))), here ? null : h("p", {}, "This journey was in another city, so its line is not on this map."), more.filter((one) => !one.last),
      unsure.length ? h("section", {}, h("h2", {}, saysDoubts(ride)), h("div", {}, unsure.slice(0, 6).map((one) => h("button", { class: "item", onclick: () => pick(one) }, h("b", {}, one.name ?? "Here"), h("em", {}, distance(one.metres)), h("small", {}, "Were you on " + one.options.map((k) => NAMES[k].toLowerCase()).join(" or ") + "?")))), unsure.length > 6 ? h("p", { class: "soft" }, "These are the longest ones.") : null) : null,
      here && unsure.unknown > 100 ? h("p", { class: "soft" }, "For " + distance(unsure.unknown) + " of this journey the map does not say if there is a sidewalk, so we cannot ask if you were on it.") : null,
      here ? h("section", {}, h("h2", {}, "Is the line in the wrong place?"), p.move ? h("p", {}, "Drag a dot to where you were. Zoom in for more dots.") : null, h("div", { class: "chips" }, h("button", { class: "chip", "aria-pressed": String(!!p.move), onclick: () => { p.move = !p.move; ui.render(); } }, p.move ? "Done moving" : "Move the line"), Object.keys(edit?.moved ?? {}).length || edit?.places?.length ? h("button", { class: "chip", onclick: () => change(ride, (e) => { e.moved = {}; delete e.places; }, "Back to where the recording was.") }, "Back to the recording") : null)) : null,
      h("details", { open: !!p.more, ontoggle: (e) => { p.more = e.target.open; } }, h("summary", {}, "What you rode, and where your phone was"), h("div", { class: "asks" }, h("h2", {}, "What was it on?"), chips(you.gears.map((g) => [g.id, g.name]), fixed.gear, (id) => { const g = you.gears.find((one) => one.id === id); if (g) change(ride, (e) => { if (g.id === ride.gear) delete e.gear; else e.gear = { id: g.id, mode: GEAR_KINDS[g.kind].mode, setup: setupOf(g) }; }, "Changed to " + g.name + (g.id === ride.gear ? "." : ", as it is in your garage now.")); }),
        h("h2", {}, "Where was your phone?"), chips(WHERE.map((id) => [id, upper(id)]), fixed.carried, (id) => set("phone", id, id ? "Saved: " + id + "." : "Saved: not known.")), board ? [h("h2", {}, "Which foot was in front?"), chips([["regular", "Left (regular)"], ["goofy", "Right (goofy)"]], fixed.stance, (id) => set("stance", id, "Saved.")), h("h2", {}, "The way you usually stand?"), chips([["usual", "Yes"], ["switch", "No, switch"]], fixed.riding, (id) => set("riding", id, "Saved."))] : null)),
      past.length ? h("section", {}, h("h2", {}, "You passed " + past.length + (past.length === 1 ? " story" : " stories")), past.slice(0, 6).map(ui.story)) : null,
      h("div", { class: "row wrap" }, h("button", { class: "chip", onclick: () => ui.open({ kind: "share" }) }, "Share"), edit ? h("button", { class: "chip", onclick: () => { const was = data.raw(ride.id); data.put(ride.id, null); after(ride); ui.say("Everything is back to the recording.", ["Undo", () => { data.put(ride.id, was); after(ride); ui.render(); }]); ui.render(); } }, "Undo all my changes") : null, h("button", { class: "chip", onclick: () => ui.open({ kind: "rides" }) }, "All your journeys")), h("p", { class: "soft" }, (Object.keys(edit?.moved ?? {}).length ? "The thin grey line is what was recorded. " : "") + "The recording itself never changes. It stays in this browser."), last];
  };
}

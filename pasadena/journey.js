// The trip on the screen: the strip that is always there, its page, the time, riding along it, and buses and trains.
// What a trip is stands in trip.js, planning with the timetable in transit.js. Where you are is only used here, never saved or sent.
import { eye, goal, clamp, groundAt, small, redraw } from "./engine.js";
import * as W from "./world.js";
import * as you from "./app/js/guide/you.js";
import * as phone from "./app/js/guide/city.js";
import * as way from "./app/js/guide/way.js";
import { distance } from "./app/js/routes.js";
import { MODES } from "./app/js/preferences.js";
import { openNow } from "./app/js/guide/town.js";
import * as telling from "./telling.js";
import * as transit from "./transit.js";
import { keepFor } from "./offline.js";
import { ruleOf } from "./rules.js";
import { makeTrip, tidy, spotOf, pending, real, clockOf, openThen, readTime, writeTime, later, firstStay, Follower, turnsBack, measure, beside } from "./trip.js";

const { CITY, index, toMap, toEarth } = W, $ = (id) => document.getElementById(id); let ui = null;
export let trip = null, shade = false; let table = null, tableAsked = null, riding = false, held = false;
const two = (n) => String(n).padStart(2, "0"), clock = (t) => { const d = new Date(+t + 500); return two(d.getHours()) + ":" + two(d.getMinutes()); }, dayOf = (d) => "" + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()), midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), secondsIn = (d) => (d - midnight(d)) / 1000;
const dayWord = (d) => { const days = Math.round((midnight(d) - midnight(ui.now())) / 86400000); return days === 0 ? "" : days === 1 ? "tomorrow " : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + " "; };
const GEAR = { skate: "board", bike: "bike", walk: "walk" }, called = () => ({ skate: "board", bike: "bike", walk: "walk" })[you.mode()] ?? GEAR.walk;

// ================================================================ one piece of the way, with your wishes. Asked twice, it is only worked out once

const legs = new Map(); export const forget = () => { legs.clear(); options = null; optionsFor = ""; };
export const wishes = () => JSON.stringify([you.gear(), you.active().id, you.active().wish, you.active().likes, shade]);
function between(a, b, how = "ride") {
  const key = how + "/" + [a.x, a.z, b.x, b.z].map((v) => v.toFixed(1)).join() + "/" + wishes(); if (legs.has(key)) return legs.get(key); const gear = how === "walk" ? phone.gears.find((g) => g.kind === "shoes") ?? { kind: "shoes", id: "on-foot", name: "Shoes" } : you.gear(), mode = you.GEAR_KINDS[gear.kind].mode;
  const [p, q] = [a, b].map((s) => phone.planner.snap(toEarth(s.x, s.z), mode)); let got = { problem: "One of these places is too far from any street." }; if (p && q) { phone.extra.shade = shade ? 8 : 0; try { got = way.plan(p, q, you.active(), gear); if (!got.yours) got = { problem: got.problem ?? "No route found with these wishes." }; } finally { phone.extra.shade = 0; } }
  if (legs.size > 260) legs.delete(legs.keys().next().value); legs.set(key, got); return got;
}
export const legOf = (a, b, how) => between(a, b, how).yours ?? null; const secondsOf = (a, b) => legOf(a, b)?.seconds ?? Infinity;

export { firstStay };
export const book = makeTrip({ secondsOf, save: (one) => ui?.keep("trip-" + CITY, one), changed: (what, undone) => { trip = book.now; if (what !== "open") $("say").hidden = true; replan(); if (what !== "open") { remember(); if (!undone) offerUndo(what); } ui.changed(); } });
let quietly = false; const offerUndo = (what) => { if (quietly) return; const said = { "a new trip": null, "a stop": "Your stops changed", "the end": "Your route now ends at " + (trip?.name ?? ""), "the start": trip ? (trip.stops[0].me ? "Your route now starts where you are" : "Your route now starts at " + trip.stops[0].name) : null, "the whole trip": "Route cancelled", "the way": "Your route changed", "the order": "The order changed" }[what]; if (said) ui.say(said + (trip?.mine && what !== "the start" ? ". " + ui.minutes(trip.mine.seconds) + " in all." : "."), ["Undo", back]); };
export const back = () => { const what = book.undo(); if (what) ui.say(what === "the whole trip" ? "Your route is back." : "Undone."); };
function remember() { if (!trip) return; const old = ui.kept("recent-" + CITY, []), mine = trip.stops.filter((s) => !s.via && !s.me && !/^(the middle of|close by)/.test(s.name)).map(({ x, z, name }) => ({ x, z, name })); ui.keep("recent-" + CITY, [...mine.reverse(), ...old].filter((s, k, all) => all.findIndex((o) => Math.hypot(o.x - s.x, o.z - s.z) < 15) === k).slice(0, 8)); if (!trip.lacks) ui.keep("last-" + CITY, spotOf(trip.stops.at(-1))); }

// ================================================================ working it out

// Everything we want to know about some pieces of riding behind each other.
function together(got) {
  const add = (of) => got.reduce((s, leg) => s + of(leg), 0), tracks = got.map((leg) => way.trackOf(leg.yours)), metres = add((l) => l.yours.metres);
  return { segments: got.flatMap((l) => l.yours.segments), walks: add((l) => l.yours.segments.reduce((s, g) => s + (g.place === "sidewalk" && !g.onFoot ? g.metres : 0), 0)), secs: got.map((l) => l.yours.seconds), parts: got.map((l) => l.yours.line.map((p) => toMap(...p))), metres, seconds: add((l) => l.yours.seconds), least: add((l) => l.shortest.metres), climb: tracks.every((t) => t.climb !== null) ? tracks.reduce((s, t) => s + t.climb, 0) : null, heights: tracks.flatMap((t) => t.heights), open: add((l) => l.yours.open ?? 0), worn: add((l) => l.yours.worn ?? 0), top: Math.max(0, ...tracks.map(way.topOf)), line: got.flatMap((l) => l.yours.line).map((p) => toMap(...p)), rough: add((l) => l.yours.rough * l.yours.metres) / (metres || 1) };
}
const whole = (line) => measure(line).at(-1);
function onlyRiding(list) {
  const got = []; for (let k = 1; k < list.length; k++) { const one = between(list[k - 1], list[k]); if (!one.yours) return { problem: one.problem }; got.push(one); }
  const mine = together(got); let d = 0; mine.list = list; mine.by = "ride"; mine.feet = mine.parts.map((line) => [line]); mine.clock = clockOf(riding ? { ...trip, when: { kind: "now" } } : trip, list, mine.secs.map((s) => s * ui.pace()), ui.now()); mine.guides = [{ kind: "ride", way: mine, stops: list.slice(1).map((s, k) => ({ s, d: (d += whole(mine.parts[k])) })) }]; return { mine };
}
// With a bus or a train where that is quicker. by "less" looks for the least riding instead.
function withVehicles(list, by) {
  const pace = ui.pace(), when = riding ? { kind: "now" } : trip.when, asked = readTime(when.at), park = you.mode() === "bike" && trip.bike === "park", less = by === "less"; let problem = null;
  const from = (leave) => {
    let t = leave, foot = false; const out = { legs: [], at: [{ comes: leave, goes: leave }], used: 0, leave }; for (let k = 1; k < list.length; k++) {
      const [a, b] = [list[k - 1], list[k]], how = foot ? "walk" : "ride", ride = between(a, b, how); if (!transit.covers(table, dayOf(t))) { problem = "old"; return null; } const start = midnight(t), rideTime = ride.yours ? ride.yours.seconds * pace : Infinity, speed = MODES[foot ? "walk" : you.mode()].speed / pace;
      const got = a.via || b.via ? null : transit.planWith(table, a, b, { day: dayOf(t), t: secondsIn(t), speed, reach: less ? 750 : foot || you.mode() === "walk" ? 1200 : 3000, walkAfter: park && !foot, late: Math.abs(t - ui.now()) < 5400000 && lateNow.day === dayOf(t) ? lateNow.map : null, pace, legOf: (p, q, h) => legOf(p, q, h === "walk" || foot ? "walk" : "ride") });
      const good = got && got.riding + 150 < (ride.yours?.metres ?? Infinity) && (less || got.comes - secondsIn(t) < rideTime - 60); if (!good && !ride.yours) { problem = ride.problem; return null; }
      const comes = good ? later(start, got.comes) : later(t, rideTime); if (good) { out.used++; if (k === 1 && !out.used0) { out.used0 = true; out.leave = later(start, got.leave); out.at[0] = { comes: out.leave, goes: out.leave }; } if (park) foot = true; } out.legs.push(good ? { got, start, comes } : { ride, how, comes }); const stay = k < list.length - 1 && !b.via ? (b.stay ?? 0) * 60 : 0; t = later(comes, stay); out.at.push({ comes, goes: t }); }
    out.there = out.at.at(-1).comes; return out;
  };
  let best; if (when.kind === "there" && asked) { let leave = later(asked, -3600); for (let n = 0; n < 14; n++) { const one = from(leave); if (!one) break; if (one.there <= asked) { best = one; const next = from(later(one.leave, 240)); if (next && next.there <= asked) { best = next; leave = later(next.leave, 240); continue; } break; } leave = later(leave, -Math.max(300, (one.there - asked) / 1000)); } } else best = from(when.kind === "leave" && asked ? asked : ui.now());
  if (!best) return { problem: problem === "old" ? tooOld() : problem ?? "No route found in time." }; if (!best.used) return { problem: transitRuns(best.leave) ? less ? "No bus or train stops close enough to both ends." : "No bus or train is quicker than going all the way yourself." : "By the timetable no bus or train runs here on this day." };
  // The pieces behind each other, for the page, the map and while you ride.
  const steps = [], rides = [], guides = []; let open = null, line = [];
  const ride = (got, how, stop, seconds) => { rides.push(got); const l = got.yours.line.map((p) => toMap(...p)); line.push(...l); steps.push({ kind: how, seconds, metres: got.yours.metres, stop: stop ?? null }); if (!open) guides.push((open = { kind: "ride", got: [], stops: [], length: 0 })); open.got.push(got); open.length += whole(l); if (stop) open.stops.push({ s: stop, d: open.length }); };
  best.legs.forEach((leg, k) => { const stop = list[k + 1]; if (leg.ride) return ride(leg.ride, leg.how === "walk" ? "walk" : "ride", stop, leg.ride.yours.seconds * pace); leg.got.parts.forEach((p, n) => { if (p.kind === "vehicle") { const v = { ...p, goes: later(leg.start, p.goes), comes: later(leg.start, p.comes) }; steps.push(v); line.push(...p.line); open = null; guides.push({ kind: "vehicle", v }); } else if (p.line) { steps.push({ kind: "walk", seconds: p.seconds, metres: whole(p.line), change: true }); line.push(...p.line); } else ride({ yours: p.got, shortest: p.got }, p.kind, n === leg.got.parts.length - 1 ? stop : null, p.seconds); }); });
  for (const g of guides) if (g.got) { g.way = together(g.got); if (g !== guides.at(-1)) g.way.part = true; } const mine = together(rides), total = (best.there - best.leave) / 1000;
  Object.assign(mine, { list, by, steps, guides, vehicles: steps.filter((s) => s.kind === "vehicle"), line, seconds: total / pace, secs: best.legs.map((l, k) => (best.at[k + 1].comes - best.at[k].goes) / 1000 / pace), parts: best.legs.map((l) => (l.ride ? l.ride.yours.line.map((p) => toMap(...p)) : l.got.parts.flatMap((p) => p.line ?? p.got.line.map((q) => toMap(...q))))), own: best.legs.map((l) => !!l.ride), feet: best.legs.map((l) => (l.ride ? [l.ride.yours.line.map((p) => toMap(...p))] : l.got.parts.filter((p) => p.got).map((p) => p.got.line.map((q) => toMap(...q))))), clock: { leave: best.leave, there: best.there, at: best.at, whole: total, late: best.leave < later(ui.now(), -90) } }); return { mine };
}
const transitRuns = (d) => { const n = table.days.indexOf(dayOf(d)); return n >= 0 && table.patterns.some((p) => p.trips.some((t) => (t.runs / 2 ** n) & 1)); };
const lastDay = () => { const d = table.days.at(-1); return new Date(+d.slice(0, 4), d.slice(4, 6) - 1, +d.slice(6)).toLocaleDateString("en-GB", { day: "numeric", month: "long" }); }, tooOld = () => "The timetable we have ends on " + lastDay() + ". We do not plan with old times.";
const work = (by) => (by === "ride" ? onlyRiding(pending(trip)) : withVehicles(pending(trip), by));
let options = null, optionsFor = "";
export function replan() {
  if (!trip) { draw(); strip(); return; } delete trip.mine; delete trip.problem; if (trip.lacks) { draw(); strip(); return; } const list = pending(trip); if (list.length < 2) { trip.done = true; draw(); strip(); return; } delete trip.done;
  if (trip.by !== "ride" && !table) { loadTable().then(() => { replan(); ui.changed(); }); Object.assign(trip, onlyRiding(list)); } else if (trip.by !== "ride" && needsAnswer()) Object.assign(trip, onlyRiding(list)); else { const got = work(trip.by); if (!got.mine && trip.by !== "ride") { trip.note = got.problem; Object.assign(trip, onlyRiding(list)); } else { delete trip.note; Object.assign(trip, got); } }
  if (trip.mine) trip.mine.wishes = wishes(); at = 0; draw(); strip();
}
const needsAnswer = () => you.mode() === "bike" && !trip.bike;
// Something you have to see or answer: then a phone shows the whole page, not only the short one.
export const asks = () => !!trip && trip.by !== "ride" && (!!trip.note || needsAnswer());
async function loadTable() { tableAsked ??= ui.timetable().then((raw) => { table = transit.readTimetable(raw, toMap); return askLate(); }).catch((error) => { tableAsked = null; console.warn(error.message); ui.say("The timetable does not come right now."); if (trip) trip.by = "ride"; }); return tableAsked; }
// How late the buses are now, when somebody can tell us. Without an answer it is "by the timetable".
const lateNow = { day: null, map: null, at: 0 }; async function askLate() { if (Date.now() - lateNow.at < 45000) return; lateNow.at = Date.now(); try { const got = await ui.late(); lateNow.map = got ? new Map([...got.list.map(([p, n, s]) => [p + "/" + n, s]), ...(got.gone ?? []).map(([p, n]) => [p + "/" + n, null])]) : null; lateNow.day = dayOf(ui.now()); } catch { lateNow.map = null; } }
// The clock of the map was set to another moment: plan again from there.
export function clockMoved() { lateNow.map = null; lateNow.at = 0; if (trip?.mine && !riding && trip.when.kind === "now") { replan(); strip(); } }
function compare() { const key = JSON.stringify([trip.stops, trip.when, trip.bike, trip.from]) + wishes() + Math.floor(+ui.now() / 60000); if (!table || needsAnswer()) return null; if (optionsFor === key) return options; optionsFor = key; options = null; setTimeout(async () => { await askLate(); if (!trip || trip.lacks || optionsFor !== key) return; const out = []; for (const by of ["ride", "transit", "less"]) { out.push({ by, ...work(by) }); await new Promise((r) => setTimeout(r)); if (!trip || optionsFor !== key) return; } const [, a, b] = out; if (b.mine && a.mine && Math.abs(b.mine.metres - a.mine.metres) < 200) out.pop(); if (!b.mine && out.length > 2) out.pop(); options = out; ui.changed(); }, 30); return null; }

// ================================================================ adding a stop on the way

// What is still ahead: the whole trip, or while you ride only from where you are.
export function ahead() { const m = trip?.mine; if (!m) return null; if (!riding || !me) return m; const list = [{ ...me, name: "where you are" }, ...trip.stops.slice(1).filter((s) => !s.had)]; if (list.length < 2) return null; return (m.vehicles ? withVehicles(list, trip.by).mine : null) ?? onlyRiding(list).mine ?? null; }
// What one more stop costs in piece leg of that way, without how long you stay: { seconds, metres, comes, goes, next }, or null when there is no way.
export function withStop(base, one, leg) {
  const stay = firstStay(one), a0 = base.list[leg], next = base.list[leg + 1], stop = { x: one.x, z: one.z, name: "", stay }, list = [...base.list.slice(0, leg + 1), stop, ...base.list.slice(leg + 1)];
  if (base.vehicles) { const got = withVehicles(list, trip.by).mine ?? onlyRiding(list).mine; return got ? { seconds: Math.max(0, (got.clock.whole - base.clock.whole - stay * 60) / ui.pace()), metres: Math.max(0, got.metres - base.metres), comes: got.clock.at[leg + 1].comes, goes: got.clock.at[leg + 1].goes, next } : null; }
  const a = legOf(a0, stop), b = a && legOf(stop, next), was = b && legOf(a0, next); if (!was) return null; const secs = [...base.secs.slice(0, leg), a.seconds, b.seconds, ...base.secs.slice(leg + 1)].map((s) => s * ui.pace()), at1 = clockOf(riding ? { ...trip, when: { kind: "now" } } : trip, list, secs, ui.now()).at[leg + 1];
  return { seconds: Math.max(0, a.seconds + b.seconds - was.seconds), metres: Math.max(0, a.metres + b.metres - was.metres), comes: at1.comes, goes: at1.goes, next };
}
// While you ride the new way begins where you are, not at the start.
// After a mark on a street, also while you ride: again from where you are, and what is behind you stays behind you. A trip with a bus or train keeps its plan while you are on it.
export function afresh() {
  forget(); if (!trip || trip.done || trip.lacks) return null; const old = trip.mine, share = riding && metresLeft() !== null && old?.metres ? metresLeft() / old.metres : 1; if (riding && old?.vehicles) return { kept: true };
  if (riding && me) trip.from = { ...me, name: "where you are" }; replan(); if (riding) { done = 0; follower.restart(); telling.rerouted(); strip(); } return { old, mine: trip.mine, more: old && trip.mine ? trip.mine.seconds - old.seconds * share : 0, moved: riding };
}
export function add(one, place = null) { if (riding && me && !trip.lacks) trip.from = { ...me, name: "where you are" }; book.stopAt(withStay(one), place); if (riding) { follower.restart(); telling.rerouted(); } }

// ================================================================ the strip: always in the same place, one tap brings the whole trip back

const short = (name) => { const s = String(name).replace(/^the middle/, "Middle").replace(/^where you are$/, "You"); return s.length > 24 ? s.slice(0, 22).trimEnd() + "…" : s; };
export function strip() {
  const box = $("strip"), { h } = ui; document.body.classList.toggle("trip", !!trip || held); box.hidden = !trip && !held; if (!trip) { if (held) box.replaceChildren(h("span", { class: "all" }, h("span", { class: "names" }, "Paused")), h("button", { class: "goon", onclick: resume }, "Continue")); return; } const m = trip.mine, stops = real(trip), arrow = () => h("i", { class: "to", "aria-hidden": "true" }, "→"), names = [];
  if (m?.vehicles) m.steps.forEach((s, k) => { if (s.change) return; if (names.length) names.push(arrow()); names.push(s.kind === "vehicle" ? h("span", { class: "pill", style: "background:" + s.colour }, s.name) : h("span", { class: "self" }, (innerWidth < 641 ? "" : (s.kind === "walk" ? "walk" : called()) + " ") + ui.minutes(s.seconds / ui.pace()))); }); else stops.forEach((s, k) => { if (k) names.push(arrow()); names.push(h("span", { class: s.had ? "had" : null }, short(s.name))); }); if (trip.lacks === "start") names.unshift(h("span", { class: "open" }, innerWidth < 641 ? "Start?" : "Choose the start"), arrow()); else if (trip.lacks) names.push(arrow(), h("span", { class: "open" }, innerWidth < 641 ? "End?" : "Choose the end"));
  // On a phone only what fits: the first, how many between, and the last. While you ride, only what still comes.
  if (innerWidth < 641 && !m?.vehicles && !trip.lacks) { const some = riding ? stops.slice(1).filter((s) => !s.had) : stops; if (some.length) { names.length = 0; names.push(...(some.length < 4 ? some : [some[0], null, some.at(-1)]).flatMap((s, k) => [...(k || riding ? [arrow()] : []), h("span", { class: s ? null : "more" }, s ? short(s.name) : some.length - 2 + " stops")])); } }
  const left = m ? remaining() : null, time = m ? h("span", { class: "time" }, h("b", {}, trip.done ? "" : ui.minutes(left / ui.pace())), h("small", { id: "there" }, "there " + dayWord(thereAt()) + clock(thereAt()))) : h("span", { class: "time" }, h("small", {}, trip.done ? "You are there" : trip.lacks ? "" : "No route found"));
  const says = "Your route: " + (stops.map((s) => s.name).join(", then ")) + (m ? ". " + ui.minutes(left / ui.pace()) + ", there at " + clock(thereAt()) : "") + ". Open it.";
  box.replaceChildren(h("button", { class: "all", "aria-label": says, onclick: () => ui.openTrip() }, h("span", { class: "names" }, names), time), held ? h("button", { class: "goon", onclick: resume }, "Continue") : h("button", { class: "undo", "aria-label": "Undo the last change of your route", title: "Undo", disabled: !book.canUndo, onclick: back }, "↶"), riding ? h("button", { class: "endit", onclick: cancel }, "End route") : h("button", { class: "undo cancel", "aria-label": "Cancel route", title: "Cancel route", onclick: cancel }, "×"));
}
// Away with the planned route. Your recorded rides are something else and stay. While you ride, the ride goes on without the route.
export function cancel() { if (!trip) return; const on = riding; quietly = true; book.clear(); quietly = false; if (on) telling.rerouted(); ui.say(on ? "Route ended. Your journey goes on." : "Route cancelled.", ["Undo", back]); ui.cancelled(); }
// How far it still is by your own power, or null when a bus or train is in it.
export const metresLeft = () => { const m = trip?.mine; if (!m || m.vehicles) return null; const all = m.guides[0].stops.at(-1).d || 1; return Math.max(0, m.metres * (1 - done / all)); };
// While you ride: what is left from where you are. Before that, the whole of it.
let at = 0, done = 0;function remaining() { const m = trip.mine; if (!riding) return m.clock.whole; if (m.vehicles) return Math.max(0, (m.clock.there - ui.now()) / 1000); const g = m.guides[0], stay = g.stops.slice(0, -1).filter((s) => !s.s.had && !s.s.via).reduce((s, o) => s + (o.s.stay ?? 0) * 60, 0); return Math.max(0, m.seconds * ui.pace() * (1 - done / (g.stops.at(-1).d || 1)) + stay); }
const thereAt = () => { const m = trip.mine; if (m.vehicles) return m.clock.there; if (riding) return later(ui.now(), remaining()); if (trip.when.kind === "now") m.clock = clockOf(trip, m.list, m.secs.map((s) => s * ui.pace()), ui.now()); return m.clock.there; };
setInterval(() => { if (!trip?.mine || document.visibilityState !== "visible") return; if (trip.mine.vehicles && !riding && trip.when.kind === "now" && ui.now() > later(trip.mine.clock.leave, 60)) { replan(); ui.changed(); } else strip(); }, 20000);

// ================================================================ the same choices on every place: start here, on the way, end here

const inTrip = (one) => trip?.stops.findIndex((s) => !s.via && Math.hypot(s.x - one.x, s.z - one.z) < 4) ?? -1, withStay = (one) => ({ ...one, name: ui.nameOf(one), stay: firstStay(one) });
export const takeMe = (one, from) => { const fresh = !trip; book.takeMe({ ...one, name: ui.nameOf(one) }, from); return fresh; };
export function go(one, report) {
  const { h } = ui, again = () => ui.render(), row = h("div", { class: "row goes" }), start = h("button", { class: "quiet", onclick: () => { book.startAt({ ...one, name: ui.nameOf(one) }); again(); } }, "Start here"); if (!trip) { row.append(h("button", { class: "main", onclick: () => ui.takeMe(one) }, "Take me here"), start, ...(report ? [report] : [])); return row; }
  const end = (main) => h("button", { class: main ? "main" : "quiet", onclick: () => ui.takeMe(one) }, "End here"); if (trip.lacks === "start") { start.className = "main"; row.append(start, end(false), ...(report ? [report] : [])); return row; } if (trip.lacks) { row.append(end(true), start, ...(report ? [report] : [])); return row; }
  const k = inTrip(one); if (k >= 0) { const n = real(trip).length, what = k === 0 ? "Your route starts here" : k === trip.stops.length - 1 ? "Your route ends here" : "This is a stop on your route"; row.append(h("p", { class: "soft in" }, what), h("button", { class: "main", onclick: () => ui.openTrip() }, "Your route"), n > 2 && k ? h("button", { class: "quiet", onclick: () => { book.remove(k); again(); } }, "Remove this stop") : "", ...(report ? [report] : [])); return row; }
  const cost = h("small", {}, "…"), stop = h("button", { class: "main two", onclick: () => { add(one); if (!ui.added()) again(); } }, "On the way", cost); row.append(stop, start, end(false), ...(report ? [report] : [])); costOf(one, cost); return row;
}
// First the page, then the sum. What it costs is the riding, without how long you stay.
const costOf = (one, out) => setTimeout(() => { if (!out.isConnected || !trip) return; const [, more] = book.cheapest(one); out.textContent = more === Infinity ? "can’t get there" : more * ui.pace() < 45 ? "no extra time" : "+" + ui.minutes(more); }, 40);

// Choosing the start or the end (a stop is chosen in adding.js): where I am, a place you had before, by search, or a tap on the map.
export function choose({ role }) {
  const { h } = ui, old = ui.kept("recent-" + CITY, []).filter((s) => !trip?.stops.some((one) => Math.hypot(one.x - s.x, one.z - s.z) < 25)); return [h("h1", {}, { start: "Where do you start?", end: "Where to?", plan: "Where is it?" }[role]), h("p", {}, (role === "start" && trip?.lacks === "start" ? "For your route to " + trip.stops.at(-1).name + ". " : "") + "Search, or tap a spot on the map."), role === "plan" ? null : h("button", { class: "main", onclick: () => ui.whereIAm((me) => chosen(role, { ...me, me: true, name: "where you are" })) }, "Where I am"), role === "start" ? h("div", { class: "chips" }, [ui.middle, ui.centre()].map((s) => h("button", { class: "chip", onclick: () => chosen(role, s) }, s.name[0].toUpperCase() + s.name.slice(1)))) : null,
    old.length ? h("section", {}, h("h2", {}, "Places you used before"), old.map((s) => h("button", { class: "item", onclick: () => chosen(role, s) }, h("b", {}, s.name)))) : null];
}
// While you ride: a route from where you are.
const headFor = (one) => book.change("a new trip", () => ({ stops: [spotOf({ ...(me ?? one), name: "where you are", me: true }), spotOf(one, ui.nameOf(one))], when: { kind: "now" }, by: "ride", bike: null }));
export function chosen(role, one) { if (role === "plan") return ui.planAt(one); if (riding && !held && role !== "start") { if (trip && !trip.lacks) book.takeMe(one, null); else headFor(one); return ui.open(null); } if (role === "start") book.startAt(one); else { if (trip) book.takeMe(one, null); else ui.takeMe(one); } ui.openTrip(true); }

// ================================================================ the page of the trip

let openRow = null; const opened = { why: false };
function rowOf(s, k, when, n) {
  const { h } = ui, last = k === trip.stops.length - 1, m = trip.mine, first = k === 0 && trip.lacks !== "start", role = first ? "start" : last ? "end" : "stop", open = openRow === k, says = [];
  if (when) { says.push(first ? "leave " + clock(when.comes) : "there " + clock(when.comes)); if (!first && !last && s.stay) says.push("stay " + s.stay + " min"); } if (s.had) says.push("you were there"); const hours = s.hours && when && !first ? openThen((d) => openNow(s.hours, d), when.comes, when.goes) : null;
  const move = (by) => { const list = trip.stops.map((o, q) => [o, q]).filter(([o]) => !o.via).map(([, q]) => q), to = list[list.indexOf(k) + by]; if (to === undefined) return; openRow = to; book.move(k, to); ui.render(); document.querySelector(".stops .open .up")?.focus(); }, set = (v) => { book.stay(k, v); ui.render(); };
  const hand = h("button", { class: "hand", "aria-label": "Drag " + s.name + " to another place in the order", onpointerdown: (e) => dragRow(e, k), onclick: () => { openRow = open ? null : k; ui.render(); } }, "≡");
  return h("li", { class: role + (open ? " open" : "") + (s.had ? " had" : ""), "data-k": k }, h("button", { class: "what", "aria-expanded": String(open), onclick: () => { openRow = open ? null : k; ui.render(); } }, h("i", { class: "mark" }, first ? "" : last ? "" : String(n)), h("span", {}, h("b", {}, s.name), h("small", {}, says.join(", ")), hours ? h("small", { class: hours.bad ? "bad" : null }, hours.text) : null)), hand,
    open ? h("div", { class: "edit" }, first || last ? null : h("div", { class: "stay" }, h("span", {}, "Stay"), h("button", { class: "chip", "aria-label": "5 minutes less", onclick: () => set((s.stay ?? 0) - 5) }, "−"), h("output", {}, (s.stay ?? 0) + " min"), h("button", { class: "chip", "aria-label": "5 minutes more", onclick: () => set((s.stay ?? 0) + 5) }, "+")), h("div", { class: "chips" }, h("button", { class: "chip up", disabled: first, onclick: () => move(-1) }, "Up"), h("button", { class: "chip", disabled: last, onclick: () => move(1) }, "Down"), first || last ? h("button", { class: "chip", onclick: () => ui.open({ kind: "choose", role }) }, "Change") : null, h("button", { class: "chip", onclick: () => ui.fly({ x: s.x, z: s.z, far: Math.min(goal.far, 380) }) }, "Look there"), first ? null : h("button", { class: "chip", onclick: () => { openRow = null; book.remove(k); ui.render(); } }, "Remove"))) : null);
}
// Dragging a row. The row under your finger tells where it goes.
function dragRow(event, k) { const list = event.target.closest("ol"), row = event.target.closest("li"), y0 = event.clientY; let to = k, moved = false; event.target.setPointerCapture(event.pointerId); const move = (e) => { if (Math.abs(e.clientY - y0) > 6) moved = true; if (!moved) return; row.style.transform = "translateY(" + (e.clientY - y0) + "px)"; row.classList.add("drag"); for (const li of list.children) { li.classList.remove("over"); const b = li.getBoundingClientRect(); if (li !== row && li.dataset.k && e.clientY > b.top && e.clientY < b.bottom) { to = +li.dataset.k; li.classList.add("over"); } } }, up = (e) => { event.target.removeEventListener("pointermove", move); event.target.removeEventListener("pointerup", up); event.target.removeEventListener("pointercancel", up); if (!moved) return; event.target.addEventListener("click", (c) => c.stopImmediatePropagation(), { capture: true, once: true }); if (to !== k && e.type === "pointerup") { openRow = null; book.move(k, to); } setTimeout(() => ui.render()); }; event.target.addEventListener("pointermove", move); event.target.addEventListener("pointerup", up); event.target.addEventListener("pointercancel", up); }
export function stopsPart() {
  const { h } = ui, m = trip.mine, when = (s) => { if (!m) return null; thereAt(); const k = m.list.indexOf(s); return k < 0 ? null : m.clock.at[k]; }; let n = 0; const rows = trip.stops.map((s, k) => (s.via ? h("li", { class: "via" }, h("span", {}, "past the point you pulled to"), h("button", { class: "off", "aria-label": "Remove the point you pulled to", onclick: () => { book.remove(k); ui.render(); } }, "×")) : rowOf(s, k, s === trip.stops[0] && m ? m.clock.at[0] : when(s), k && k < trip.stops.length - 1 ? ++n : 0)));
  return h("section", {}, h("ol", { class: "stops" }, trip.lacks === "start" ? h("li", { class: "start" }, h("button", { class: "what", onclick: () => ui.open({ kind: "choose", role: "start" }) }, h("i", { class: "mark" }), h("span", {}, h("b", {}, "Choose where you start")))) : null, rows, trip.lacks === "end" ? h("li", { class: "end" }, h("button", { class: "what", onclick: () => ui.open({ kind: "choose", role: trip.lacks }) }, h("i", { class: "mark" }), h("span", {}, h("b", {}, "Choose where to")))) : null), h("div", { class: "chips" }, real(trip).length > 3 ? h("button", { class: "chip", onclick: () => { book.best(); ui.render(); } }, "Best order") : null, trip.stops[0].me ? null : h("button", { class: "chip", onclick: () => ui.whereIAm((me) => { book.startAt({ ...me, me: true, name: "where you are" }); ui.render(); if (trip?.mine) lookAt(); }) }, "Start where I am"), trip.lacks ? null : h("button", { class: "chip", onclick: () => { book.turn(); ui.render(); } }, "Turn around"), trip.stops.some((s) => s.had) && !riding ? h("button", { class: "chip", onclick: () => { book.change("the start", (now) => { delete now.from; for (const s of now.stops) delete s.had; }); ui.render(); } }, "From the beginning") : null));
}
export function timePart() {
  const { h } = ui; if (trip.lacks || riding) return null; const w = trip.when, m = trip.mine, choose1 = (kind) => { const base = later(ui.now(), 3600), at1 = w.at ?? writeTime(new Date(base.getFullYear(), base.getMonth(), base.getDate(), base.getHours(), Math.ceil(base.getMinutes() / 15) * 15)); book.set("the time", { when: kind === "now" ? { kind } : { kind, at: at1 } }); ui.render(); };
  return h("section", { class: "when" }, h("div", { class: "chips" }, [["now", "Leave now"], ["leave", "Leave at"], ["there", "Be there at"]].map(([kind, name]) => h("button", { class: "chip", "aria-pressed": String(w.kind === kind), onclick: () => choose1(kind) }, name))), w.kind === "now" ? null : h("input", { type: "datetime-local", class: "text", "aria-label": w.kind === "leave" ? "Leave at" : "Be there at", value: w.at, onchange: (e) => { if (readTime(e.target.value)) { book.set("the time", { when: { kind: w.kind, at: e.target.value } }); ui.render(); } } }), m?.clock.late && w.kind !== "now" ? h("p", { class: "bad" }, w.kind === "there" ? "That is too soon: you should have left at " + clock(m.clock.leave) + "." : "That time has passed.") : null);
}
export const timeNote = () => { const { h } = ui, some = trip.stops.some((s) => s.hours), pace = ui.pace(); return h("p", { class: "soft" }, "Times are estimated, with your speed on “" + (pace > 1.1 ? "Easy" : pace < 0.9 ? "Fast" : "Usual") + "”." + (some ? " Opening hours come from the map; hours on holidays are not in our data." : "") + (trip.stops.slice(1, -1).some((s) => !s.via && !s.hours) ? " Of a stop without hours we don’t know when it is open." : "")); };
// Only riding, and with a bus or train, side by side.
export function choicesPart() {
  const { h } = ui; if (!trip.mine || trip.lacks || riding) return null; const pick = (by) => { quietly = true; book.set("bus or train", { by }); quietly = false; ui.render(); };
  if (!table) return h("section", {}, h("button", { class: "chip in", onclick: () => { ui.say("Looking in the timetable…"); loadTable().then(() => { if (table) { $("say").hidden = true; ui.render(); } }); } }, "With a bus or train?"));
  if (needsAnswer()) return h("section", {}, h("h2", {}, "What do you do with your bike?"), h("div", { class: "chips" }, h("button", { class: "chip", onclick: () => { book.set("your bike", { bike: "take" }); ui.render(); } }, "Take it along"), h("button", { class: "chip", onclick: () => { book.set("your bike", { bike: "park" }); ui.render(); } }, "Park it at the first stop")));
  const list = compare(); if (!list) return h("section", {}, h("p", { class: "soft" }, "Comparing with a bus or train…")); const word = { skate: "Only your board", bike: "Only your bike", walk: "Only walking" }[you.mode()];
  return h("section", {}, h("div", { class: "ways" }, list.map(({ by, mine, problem }) => { if (!mine) return h("p", { class: "soft" }, problem); const v = mine.vehicles ?? []; return h("button", { "aria-pressed": String(trip.by === by), onclick: () => pick(by) }, h("b", {}, ui.minutes(mine.seconds)), h("span", {}, v.length ? v.map((s) => h("i", { class: "pill", style: "background:" + s.colour }, s.name)) : word), h("small", {}, by === "ride" ? distance(mine.metres) : "leave " + clock(mine.clock.leave) + ", there " + clock(mine.clock.there)), by === "ride" ? null : h("small", {}, distance(mine.metres) + " by yourself, " + (v.length === 1 ? "no change" : v.length - 1 + (v.length === 2 ? " change" : " changes")))); })), you.mode() === "bike" ? h("button", { class: "chip in", onclick: () => { book.set("your bike", { bike: trip.bike === "take" ? "park" : "take" }); ui.render(); } }, trip.bike === "take" ? "Your bike comes along. Park it instead" : "You park your bike. Take it along instead") : null);
}
// "93 7TH - CLARK TO ALONDRA BLVD" for line 93 becomes "7th - Clark to Alondra Blvd".
const headOf = transit.headOf;
const KIND = { bus: "Bus", train: "Train", tram: "Tram", boat: "Boat" };
export function stepsPart() {
  const { h } = ui, m = trip.mine; if (!m?.vehicles) return trip.note && trip.by !== "ride" ? h("p", { class: "soft note" }, trip.note) : null; const bad = you.mode(), told = new Set();
  const rows = m.steps.map((s) => { if (s.kind !== "vehicle") return h("li", {}, h("span", {}, s.change ? "Walk to the other stop, " + ui.minutes(s.seconds / ui.pace()) : (s.kind === "walk" ? "Walk " : { skate: "Skate ", bike: "Ride ", walk: "Walk " }[bad]) + ui.minutes(s.seconds / ui.pace()) + ", " + distance(s.metres) + (s.stop ? ", to " + s.stop.name : ""))); const miss = s.next === null ? "It is the last one of the day." : "Miss it? The next one comes " + ui.minutes(s.next / ui.pace()) + " later.";
    return h("li", { class: "on" }, h("div", {}, h("i", { class: "pill", style: "background:" + s.colour }, s.name), " ", h("b", {}, KIND[s.what] + " to " + headOf(s))), h("div", { class: "two" }, h("b", {}, clock(s.goes)), h("span", {}, s.from.name + (s.from.platform ? ", platform " + s.from.platform : ""))), h("div", { class: "two" }, h("b", {}, clock(s.comes)), h("span", {}, s.to.name + ", " + (s.stops === 1 ? "the next stop" : s.stops + " stops"))), h("small", {}, (s.live ? (Math.abs(s.late) < 60 ? "Live: on time. " : "Live: " + Math.round(Math.abs(s.late) / 60) + " min " + (s.late > 0 ? "late. " : "early. ")) : "By the timetable. ") + miss)); });
  const rules = m.vehicles.map((s) => s.by).filter((by) => !told.has(by) && told.add(by)).map((by) => { const rule = ruleOf(by), key = bad === "skate" ? "board" : bad === "bike" && trip.bike === "take" ? (you.gear().kind === "folding" ? "fold" : "bike") : null; if (!key) return null; const got = rule?.[key]; return h("p", { class: "soft note" + (got?.[0] === "no" ? " bad" : "") }, h("b", {}, by + ": "), got ? got[1] + " " : "we did not find a rule about a " + (key === "board" ? "board" : "bike") + ", so ask. ", got && rule.url ? h("a", { href: rule.url, target: "_blank", rel: "noreferrer noopener" }, rule.seen ? "Read it there" : "Check it there, we could not open the page") : null); });
  return h("section", {}, h("h2", {}, "Your route, step by step"), h("ol", { class: "steps" }, rows), rules, trip.bike === "park" && bad === "bike" ? h("p", { class: "soft" }, "Your bike stays at " + m.vehicles[0].from.name + ". If you can lock it there is not known.") : null, h("p", { class: "soft" }, "The timetable we have was made on " + new Date(table.made + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" }) + " and ends on " + lastDay() + ". Only routes inside this map. You need a ticket; prices are not in our data."));
}
export const arrives = () => (trip?.mine && !trip.done && !trip.lacks ? thereAt() : null);
export const byTransit = () => !!trip?.mine?.vehicles;

// ================================================================ on the map

let wide = 5, drawnKeys = [];
export function draw() {
  wide = clamp(eye.far / 170, 2, 40); const m = trip?.mine; { const way1 = m ? (m.vehicles ? m.guides.filter((g) => g.way).map((g) => g.way.line) : [m.line]) : null; W.lines("tripedge", way1, "#ffffff", wide * 1.55, 1); W.lines("trip", way1, "#ff1f6b", wide, 1.2); }; const old = drawnKeys; drawnKeys = [];
  (m?.vehicles ?? []).slice(0, 9).forEach((v, k) => { const key = "trip-" + k; drawnKeys.push(key); W.lines(key, [v.line], v.colour, wide * 1.15, 1.3); }); for (const key of old) if (!drawnKeys.includes(key)) W.lines(key, null);
  const goalAt = trip && trip.lacks !== "end" ? trip.stops.at(-1) : null; W.lines("goal", goalAt ? W.circle(goalAt.x, goalAt.z, wide * 1.6) : null, "#ff1f6b", wide * 0.7, 1.6); W.lines("ends", trip ? trip.stops.filter((s) => !s.via && s !== goalAt).flatMap((s) => W.circle(s.x, s.z, wide * 1.6)) : null, "#2a2cff", wide * 0.7, 1.6); W.lines("bends", trip?.stops.some((s) => s.via) ? trip.stops.filter((s) => s.via).flatMap((s) => W.circle(s.x, s.z, wide * 0.9)) : null, "#ff1f6b", wide * 0.9, 1.7);
}
setInterval(() => { if (trip && Math.abs(Math.log(clamp(eye.far / 170, 2, 40) / wide)) > 0.25) draw(); }, 350);
// Turned like the screen, all these points [x, z] in the part that no panel covers.
export function fit(points, least = 380, high = 0.135) { const c = Math.cos(goal.turn), s = Math.sin(goal.turn); let a = Infinity, b = -Infinity, p = Infinity, q = -Infinity; for (const [x, z] of points) { const u = x * c - z * s, v = x * s + z * c; a = Math.min(a, u); b = Math.max(b, u); p = Math.min(p, v); q = Math.max(q, v); } const upright = innerWidth < 641, far = clamp(upright ? Math.max((b - a) * 3.9, (q - p) * 4) + 120 : Math.max(b - a, (q - p) * 1.4) * 1.5 + 260, least, upright ? 25000 : 15000), u = (a + b) / 2 - (upright ? 0 : far * 0.14), v = (p + q) / 2 + (upright ? far * high : 0); return ui.fly({ x: u * c + v * s, z: v * c - u * s, far, tilt: upright ? 1.15 : 1 }, 1.6); }
export function lookAt() { if (trip?.mine) fit(trip.mine.line); }

// Pull the line to go another way. With a mouse right away; with a finger only after holding it still, so that it never fights with moving the map.
export function closeTo(px, py, reach) {
  const m = trip?.mine; if (!m || eye.far > 9000) return null; const g = groundAt(px, py); if (!g) return null; const metres = eye.far / innerHeight; for (const [k, s] of trip.stops.entries()) if (s.via && Math.hypot(s.x - g.x, s.z - g.z) < reach * metres * 1.5) return { bend: k, g };
  let best = null; m.parts.forEach((line, k) => { if (m.own && !m.own[k]) return; if (line.length < 2) return; const one = beside(line, measure(line), g.x, g.z); if (one.off < reach * metres && (!best || one.off < best.off)) best = { off: one.off, leg: k, g }; }); return best;
}
export function grab(px, py, touch) {
  const hit = closeTo(px, py, touch ? 22 : 9); if (!hit) return null; const m = trip.mine, moving = hit.bend !== undefined, a = moving ? trip.stops[hit.bend - 1] : m.list[hit.leg], b = moving ? trip.stops[hit.bend + 1] : m.list[hit.leg + 1]; let spot = null; if (touch) { navigator.vibrate?.(15); ui.say("Pull the line to where you want to go past."); }
  return { move(x, y) { const g = groundAt(x, y); if (!g || !W.inside(g.x, g.z)) return; if (Math.hypot(x - px, y - py) > 6) spot = g; W.lines("pull", [[[a.x, a.z], [g.x, g.z], [b.x, b.z]], ...W.circle(g.x, g.z, wide * 1.4)], "#0d0f14", wide * 0.7, 2); }, up(cancelled) { W.lines("pull", null); if (!spot || cancelled) return; const one = { x: spot.x, z: spot.z, name: "your own way" }; if (moving) book.moveTo(hit.bend, one); else { const k = trip.stops.indexOf(b); book.pass(k < 0 ? 0 : k - 1, one); } if (!trip?.mine) { ui.say("There is no route past that spot.", ["Undo", back]); } ui.changed(); } };
}

// ================================================================ while you ride

const follower = new Follower(); let newAt = 0, lastHad = null, me = null;
export const paused = () => held, active = () => riding && !held;
export function begin() { book.seal(); riding = true; held = false; at = 0; done = 0; lastHad = null; newAt = 0; follower.restart(); telling.begin(); if (trip?.mine) keepFor(trip.mine.line, (got) => { if (!got.missing && riding) ui.say("Ready for when the signal goes: " + Math.max(1, Math.round(got.bytes / 1e6)) + " MB kept on this device."); }); if (trip?.mine?.by !== "ride" || trip?.when.kind !== "now") replan(); strip(); atStop(); }
export function end() { const there = trip?.done; riding = held = false; if (there) { quietly = true; book.clear(); quietly = false; } else if (trip) { delete trip.from; delete trip.ahead; replan(); } strip(); return there; }
export function pause() { held = true; telling.hush(); strip(); ui.pausing(); } export function resume() { held = false; follower.restart(done); telling.rerouted(); strip(); ui.pausing(); }
const guide = () => trip?.mine?.guides?.[at] ?? null;
export function moved(x, z, fix, speed) {
  me = { x, z }; if (held) return; const g = guide(); if (!g || trip.done) return telling.moved(x, z, speed, null);
  if (g.kind === "vehicle") { if (Math.hypot(x - g.v.to.x, z - g.v.to.z) < 90) { nextGuide(); telling.announce("You are at " + g.v.to.name + "."); return moved(x, z, fix, speed); } boardNote(g.v); return; }
  g.at ??= measure(g.way.line); const said = follower.feed({ x, z, accuracy: fix.accuracy ?? 10, t: fix.t ?? Date.now() }, { line: g.way.line, at: g.at }, lastHad); if (said.state === "weak") return;
  if (said.state === "on") { done = said.d; for (const one of g.stops) if (!one.s.had && !one.passed && one.d - said.d < 18) had(one, g); }
  const next = g.stops.find((one) => !one.s.had && !one.passed); if (next && Math.hypot(next.s.x - x, next.s.z - z) < 28) had(next, g);
  if (trip.done) return strip(); if (at < trip.mine.guides.length - 1 && said.state === "on" && g.at.at(-1) - said.d < 25) { nextGuide(); const v = guide()?.v; if (v) { boardNote(v); telling.announce(KIND[v.what] + " " + v.name + " leaves from here at " + clock(v.goes) + "."); } return strip(); }
  if (said.state === "away" && Date.now() - newAt > 9000) return newWay(x, z, said.heading, fix); telling.moved(x, z, speed, g.way); strip();
}
function had(one, g) { one.passed = true; if (one.s === trip.ahead) { delete trip.ahead; return; } const k = trip.stops.indexOf(one.s); if (k < 0) return; one.s.had = true; lastHad = { x: one.s.x, z: one.s.z }; if (k === trip.stops.length - 1) { trip.done = true; if (!one.s.check) ui.say("You are there."); telling.announce("You are there."); } else if (!one.s.via && !one.s.check) ui.say("You are at " + one.s.name + (one.s.stay ? ". You planned to stay " + one.s.stay + " min." : "."), ["Pause", pause]); book.touch(); }
// You already stand at the stop where the first bus leaves.
const atStop = () => { const g = guide(), v = trip?.mine?.guides?.[at + 1]?.v; if (g?.way && v && whole(g.way.line) < 45) { nextGuide(); boardNote(v); } };
function nextGuide() { at++; done = 0; follower.restart(); telling.rerouted(); strip(); }
const boardNote = (v) => telling.note(KIND[v.what] + " " + v.name + " to " + headOf(v) + ", " + clock(v.goes) + " from " + v.from.name + ". Get off at " + v.to.name + ", " + clock(v.comes) + ".", ["I missed it", () => { if (me) newWay(me.x, me.z, null, {}); }]);
// Off the line: a new way from here, with the same wishes and every stop that is still to come. Calm, and never back on the spot for a small detour.
export function newWay(x, z, heading) {
  newAt = Date.now(); const before = wishes(), next = trip.stops.slice(1).find((s) => !s.had && !s.via); for (const s of trip.stops) if (s.via && !s.had) { const k = trip.stops.indexOf(s); if (!next || k < trip.stops.indexOf(next)) s.had = true; }       // bends of the old way before the next stop are over
  trip.from = { x, z, name: "where you are" }; delete trip.ahead; const old = trip.mine; replan(); if (!trip.mine) { trip.mine = old; delete trip.problem; telling.note("You are off the map’s streets. The old line is still there."); return; }
  const first = () => trip.mine.guides[0].way?.line ?? []; if (turnsBack(first(), heading)) { const straight = trip.mine, plain = straight.metres; let better = null; for (const far of [70, 140, 220]) { const p = { x: x + heading[0] * far, z: z + heading[1] * far, name: "ahead", via: true }; if (!W.inside(p.x, p.z)) continue; trip.ahead = p; replan(); if (trip.mine && !turnsBack(first(), heading) && trip.mine.metres < plain + 450 && trip.mine.metres < plain * 1.8 + 120) { better = trip.mine; break; } } if (!better) { delete trip.ahead; replan(); } }
  at = 0; done = 0; follower.restart(); telling.rerouted(); console.assert(before === wishes()); trip.fresh = (trip.fresh ?? 0) + 1; ui.say("New route from here, " + ui.minutes(trip.mine.seconds) + ".", next && next !== trip.stops.at(-1) ? ["Skip " + short(next.name), () => skip(next)] : null); telling.announce("New route from here."); strip(); book.touch(); atStop();
}
export function skip(one) { quietly = true; const k = trip.stops.indexOf(one); if (k > 0) book.remove(k); quietly = false; ui.say("Without " + short(one.name) + ".", ["Undo", back]); }

// Tapped on the map while you ride: a small card, and the directions go on.
export function card(one) {
  const { h } = ui, box = $("near"); if (!one) { box.hidden = true; return; } const cost = h("small", {}, trip && !trip.lacks ? "…" : ""), name = h("b", {}, ui.nameOf(one)); one.named?.then((text) => { if (text) { one.name = text; name.textContent = text; } }); box.hidden = false;
  box.replaceChildren(h("div", { class: "top" }, h("div", {}, name, h("small", {}, one.says ?? "")), h("button", { class: "off", "aria-label": "Close", onclick: () => card(null) }, "×")), h("div", { class: "row" }, h("button", { class: "main two", onclick: () => { if (trip && !trip.lacks) add(one); else headFor(one); card(null); } }, trip && !trip.lacks ? "On the way" : "Take me here", cost), h("button", { class: "quiet", onclick: () => { card(null); ui.open({ ...one.page, over: true }); } }, "Read more"))); if (trip && !trip.lacks) costOf(one, cost);
}

export function setup(given) { ui = given; new ResizeObserver(() => document.body.style.setProperty("--low", ($("riding").hidden ? 0 : $("riding").offsetHeight) + "px")).observe($("riding")); new ResizeObserver(() => document.body.style.setProperty("--panel", $("bar").offsetHeight + "px")).observe($("bar")); shade = ui.kept("shade-wish", false); Object.assign(ui.PAGES, { choose }); const old = tidy(ui.kept("trip-" + CITY, null), W.inside); if (old) { delete old.from; book.open(old); trip.name = trip.stops.at(-1).name; } else strip(); }
export const setShade = (v) => { shade = v; ui.keep("shade-wish", v); };
// For tests only: another time on the clock of the trip.
export const pretend = (from) => { const real1 = ui.now, off = from - real1(); ui.now = () => new Date(+real1() + off); };
export const stateOf = () => ({ at, done, riding, held, table: !!table, follower });

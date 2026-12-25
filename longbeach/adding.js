// + Add: something on the way, the same page while you plan and while you ride. What fits is worked out in along.js; what a stop costs in journey.js.
import { eye } from "./engine.js";
import { distance } from "./app/js/routes.js";
import { openNow } from "./app/js/guide/town.js";
import * as you from "./app/js/guide/you.js";
import * as journey from "./journey.js";
import { nearWay, worthIt, stateOf, choose, ideas, NAMES, REACH, WIDER } from "./along.js";

let ui = null; export const setup = (given) => { ui = given; ui.PAGES.add = page; };
const THINGS = {
  coffee: ["Coffee", "M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9.500h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3v2M12.500 3v2"], food: ["Food", "M7 3v7M4 3v4a3 3 0 0 0 6 0V3M7 10v11M17 3c-2 2-3 5-3 9h3v9"], toilet: ["Bathroom", "M7.500 4.500h.010M7.500 8v7M4.500 9.500h6M7.500 15l-2 5M7.500 15l2 5M16.500 4.500h.010M16.500 8l-3 7h6zM15.500 15v5M17.500 15v5"], water: ["Water", "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"],
  groceries: ["Shop", "M4 9l1-5h14l1 5M4 9h16M6 9v12h12V9M10 21v-6h4v6"], park: ["Park", "M12 3l6 8h-3l4 6H5l4-6H6zM12 17v4"], skate: ["Skate spot", "M2 9c1 2 2 3 4 3h12c2 0 3-1 4-3M7 16.500a1.500 1.500 0 1 0 .010 0M17 16.500a1.500 1.500 0 1 0 .010 0M7 12v3M17 12v3"], repair: ["Bike repair", "M20 7a5 5 0 0 1-6.500 5.500L7 19a2 2 0 0 1-3-3l6.500-6.500A5 5 0 0 1 16 3l-2.500 3.500 3 3z"], sit: ["Bench", "M4 11h16M5 11V7h14v4M6 11v7M18 11v7M4 14h16"], todo: ["See something", "M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z"],
};
const buttons = () => ["coffee", "food", "toilet", "water", "groceries", "park", { bike: "repair", walk: "sit" }[you.mode()] ?? "skate", "todo"], COLOUR = "#2a2cff";

// ================================================================ working it out, a few at a time, so that the page keeps answering

let search = null; const pause = () => new Promise((done) => setTimeout(done));
export const forget = () => { search = null; };
function look(what, make) {
  const { trip } = journey, key = what + "/" + JSON.stringify([trip.stops, trip.when, trip.by, trip.bike]) + journey.wishes() + ui.stamp() + Math.floor(Date.now() / 120000); if (search?.key === key) return search;
  const base = journey.ahead(); search = { key, base, done: false, all: [] }; if (!base) { search.done = true; return search; }
  Object.assign(search, make(base)); work(search); return search;
}
async function work(one) {
  let began = performance.now(); await pause();
  for (const each of one.todo) {
    if (search !== one) return; const cost = journey.withStop(one.base, each.p, each.leg);
    if (cost) one.all.push({ ...each, ...cost, ...stateOf(each.p, cost.comes, cost.goes, (p, when) => openNow(p.hours, when)) });
    if (performance.now() - began > 30) { await pause(); began = performance.now(); }
  }
  if (search !== one) return; one.done = true; ui.refresh();
}
const end = (base) => base.list.at(-1), toEnd = (base) => (one) => ({ ...one, toEnd: Math.hypot(one.p.x - end(base).x, one.p.z - end(base).z) });
const along = (subject, places, reach) => look(subject + reach, (base) => { const near = nearWay(places, base.feet, base.list, reach); return { count: near.length, todo: worthIt(near, base.list, base.vehicles ? 8 : 18).map(toEnd(base)) }; });
// By name: also far from the way, because you asked for it.
const named = (text, list) => look("name " + text, (base) => ({ count: list.length, todo: list.flatMap((p) => nearWay([p], base.feet, base.list, 1e6)).map(toEnd(base)) }));
function passing() {
  return look("ideas", (base) => { const wet = ui.rain(), mode = you.mode(), pool = ui.POOL, own = mode === "bike" ? ["repair", pool.repair()] : mode === "walk" ? ["park", [...pool.sit(), ...pool.park()]] : ["skate", wet ? ui.dry() : pool.skate()], inside = ["todo", pool.museum()], outside = ["todo", pool.todo()];
    return { todo: ideas(wet ? [inside, ["coffee", pool.coffee()], own] : [own, outside, ["coffee", pool.coffee()]], base.feet, base.list).map(toEnd(base)) }; });
}

// ================================================================ the page

const extra = (one) => (one.seconds * ui.pace() < 45 && one.metres < 60 ? "no extra time" : (one.seconds * ui.pace() < 45 ? "" : "+" + ui.minutes(one.seconds) + ", ") + (one.metres < 60 ? "same distance" : (one.seconds * ui.pace() < 45 ? "+" : "") + distance(one.metres)));
const clock = (d) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function put(one) {
  const { trip } = journey, next = one.next, name = ui.nameOf(one.p), riding = journey.active(); journey.add({ ...one.p, name }, trip.stops.indexOf(next)); forget();
  if (riding) ui.open(null); else ui.render();
}
const called = (names) => names.map((n, k) => (k ? NAMES[n].toLowerCase() : NAMES[n])).join(", ").replace(/, ([^,]+)$/, " and $1");
function row(one, { names = null, why = null } = {}) {
  const { h } = ui, name = ui.nameOf(one.p), kind = ui.kindSays(one.p), says = [kind, kind ? one.text.replace(/^./, (c) => c.toLowerCase()) : one.text, names ? "there " + clock(one.comes) : null].filter(Boolean).join(", ");
  return h("div", { class: "plus" + (names ? " pick" : "") }, h("button", { class: "item", onclick: () => ui.show(one.p) }, names ? h("i", { class: "names" }, called(names)) : null, h("b", {}, name), h("em", {}, extra(one)), h("small", { class: ["closed", "soon"].includes(one.state) ? "bad" : null }, says), why ? h("small", { class: "why" }, why) : null), h("button", { class: "quiet", "aria-label": "Add " + name + " as a stop", onclick: () => put(one) }, "+"));
}
const waiting = () => ui.h("p", { class: "soft", role: "status" }, "Looking along your way…");
function pins(picks, rest) { ui.pins([...picks.map(({ one, names }) => ({ ...one.p, name: ui.nameOf(one.p), colour: COLOUR, tag: called(names) })), ...rest.slice(0, 10).map((one) => ({ ...one.p, name: ui.nameOf(one.p), colour: "#7d8592" }))]); }

function page({ q = "", thing = null, reach = REACH }) {
  const { h } = ui, { trip } = journey, riding = journey.active(); if (!trip?.mine || trip.lacks) { ui.pins([]); return [h("h1", {}, "Add to your trip"), h("p", {}, trip?.done ? "You are there." : "There is no way yet to add something to. Choose where you go first.")]; }
  const text = q.trim(), asked = text.length > 1 ? ui.question(text) : null, subject = thing ?? asked?.subject ?? null, list = thing ? ui.POOL[thing]() : asked ? ui.poolOf(asked) : null;
  const foot = riding ? null : h("div", { class: "ready" }, h("p", {}, h("b", {}, ui.minutes(trip.mine.seconds)), ", " + distance(trip.mine.metres) + (trip.stops.filter((s) => !s.via).length > 2 ? ", " + ((n) => n + (n === 1 ? " stop" : " stops"))(trip.stops.filter((s) => !s.via).length - 2) : "")), h("button", { class: "main", onclick: () => ui.openTrip() }, "Done"));
  if (!subject && text.length < 2) return [...front(riding), foot];
  const title = thing ? THINGS[thing][0] : asked?.title || "“" + text + "”", notes = asked ? ui.notesOf(asked) : [], body = [];
  if (list) body.push(...found(along(thing ?? text, list, reach), subject, { q, thing, reach }, riding));
  else { const names = ui.results(text).filter((one) => one.x !== undefined).slice(0, 6); if (!names.length) { ui.pins([]); body.push(h("p", {}, "Nothing found with that name. Try another word, or one of the buttons.")); } else { const got = named(text, names); if (!got.done) body.push(waiting()); else { pins([], got.all); body.push(h("div", {}, got.all.map((one) => row(one)))); if (!got.all.length) body.push(h("p", {}, "There is no way to it from here.")); } } }
  return [h("div", { class: "head" }, h("h1", {}, title), h("button", { class: "chip", onclick: () => ui.open({ kind: "add" }, true) }, "Something else")), notes.map((one) => h("p", { class: "soft note" }, one)), body, foot];
}
function found(got, subject, about, riding) {
  const { h } = ui; if (!got.base) return [h("p", {}, "There is no way to add to right now.")]; if (!got.done) return [waiting()];
  const { picks, rest } = choose(got.all, subject), wide = about.reach >= WIDER; pins(picks, riding ? [] : rest);
  if (!picks.length) return [h("p", {}, "Nothing we know of within " + distance(about.reach) + " of your way" + (journey.byTransit() ? ", where you go by yourself." : ".")), wide ? null : h("button", { class: "quiet", onclick: () => ui.open({ kind: "add", ...about, reach: WIDER }, true) }, "Look further away")];
  const shut = got.all.every((one) => one.state === "closed");
  return [shut ? h("p", { class: "note bad" }, "Everything we know here is closed when you get there.") : null, h("div", { class: "picks" }, picks.map((pick) => row(pick.one, riding ? { names: pick.names } : pick))), riding || !rest.length ? null : h("section", {}, h("h2", {}, "Others along your way"), h("div", {}, rest.slice(0, 12).map((one) => row(one)))),
    subject === "groceries" && !riding ? h("button", { class: "chip in", onclick: () => ui.open({ kind: "add", q: "shops" }, true) }, "All kinds of shops") : null, !riding && got.all.some((one) => one.p.hours) && ui.holiday() ? h("p", { class: "soft" }, "Holiday hours are not known, so check first.") : null, ui.from("osm")];
}
function front(riding) {
  const { h } = ui, grid = h("div", { class: "six" + (riding ? " large" : "") }, buttons().map((id) => h("button", { onclick: () => ui.open({ kind: "add", thing: id }) }, ui.S(THINGS[id][1]), THINGS[id][0]))); if (riding) { ui.pins([]); return [h("h1", {}, "What do you need?"), grid]; }
  const got = passing(), some = got.done ? got.all.filter((one) => one.state !== "closed" && one.seconds * ui.pace() < 240).slice(0, 3) : []; pins([], some);
  const old = ui.kept("recent-" + ui.CITY, []).filter((s) => !journey.trip.stops.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 15)).slice(0, 4);
  return [h("div", {}, h("h1", {}, "Add to your trip"), h("p", { class: "soft" }, "Or type it, or tap a place on the map.")), grid, got.done ? (some.length ? h("section", {}, h("h2", {}, "You will pass close to"), h("div", {}, some.map((one) => row(one)))) : null) : waiting(),
    old.length ? h("section", {}, h("h2", {}, "Places you used before"), h("div", {}, old.map((s) => h("button", { class: "item", onclick: () => { journey.add(s); forget(); ui.render(); } }, h("b", {}, s.name), h("em", {}, "+"))))) : null];
}

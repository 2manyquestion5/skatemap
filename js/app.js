// skatemap: from A to B the way you like it, on this device only.
//
// The screen is a map with a street along the bottom (the dock), and your ride stands on it. The
// dock shows one thing at a time: home, a route, a ride you are making, or what that ride brought.
// Everything else (search, garage, a street, the colours of the map) is a sheet over it.

import * as store from "./store.js";
import { FIRST_GEAR, GEAR_KINDS, feel, suggestedLimits } from "./gear.js";
import { BOARDS, SIGNS, lookOf, readableOn, sideView } from "./drawings.js";
import { VIEWS, collection, colourBy, lineShape, makeMap, pointShape, showAerial, streetShapes } from "./map.js";
import { Network, metresBetween } from "./network.js";
import { loadPack } from "./pack.js";
import { $, fill, make, say } from "./page.js";
import { MODES, NEVERS, firstPreferences } from "./preferences.js";
import { startRecorder } from "./recorder.js";
import { QUIET, at, pieces, rideMetres, ridesOn } from "./ride.js";
import { allowSound, play } from "./sound.js";
import { connectPocket, inPocket, outOfPocket, pocketSays, toPocket } from "./pocket.js";
import { carryName, fromBefore, isDark, isKnown, showCarry } from "./carry.js";
import { loadLooks } from "./look.js";
import { estimate } from "./roughness.js";
import { BUSY, Planner, distance, reasons, sameRoute } from "./routes.js";
import { Search } from "./search.js";
import { Strip } from "./strip.js";
import { showPlace, showStreet } from "./card.js";
import { showIdeas, showShared } from "./ideas.js";
import { kindPicker, showGarage } from "./garage.js";

const AREA = "groningen";

const app = {
  mode: "skate", from: null, to: null, screen: "home", sheet: null, view: "none", picking: null,
  options: [], chosen: 0, blocked: null,
  rides: [], spots: [], marks: [], routes: [], ideas: [], gears: [], using: {}, prefs: {},
  choices: new Map(), corrections: new Map(),
};
let map, network, planner, search, recorder, strip, rider, skatePlaces = [], streetsStale = true;

const gear = () => app.gears.find((one) => one.id === app.using[app.mode]) ?? app.gears.find((one) => GEAR_KINDS[one.kind].mode === app.mode) ?? app.gears[0];
const wishes = (prefs = app.prefs[app.mode]) => ({ mode: app.mode, prefs, roughness: app.roughness, gear: gear(), choices: app.choices });
const problem = (error) => { console.error(error); say("Something went wrong: " + error.message, 10); };
const show = (id, features) => map.getSource(id).setData(collection(features));
const route = () => app.options[app.chosen]?.route;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- what you marked

// A mark is kept as a place on the map, not as a street number: a new version of the map can
// number its streets differently, but the place stays.
function applyMarks() {
  app.choices.clear();
  app.corrections.clear();
  for (const mark of app.marks) {
    const near = network.nearest([mark.lng, mark.lat], 20);
    if (!near) continue;
    if (mark.choice) app.choices.set(near.street, mark.choice);
    if (mark.paving) app.corrections.set(near.street, mark.paving);
  }
}

async function markStreet(street, change) {
  const line = network.line(street);
  // The middle of the street is the place least likely to be confused with a side street.
  const [a, b] = [line[(line.length - 1) >> 1], line[line.length >> 1]];
  const old = app.marks.find((mark) => network.nearest([mark.lng, mark.lat], 20)?.street === street);
  const mark = { id: old?.id ?? crypto.randomUUID(), lng: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2, choice: old?.choice ?? null, paving: old?.paving ?? null, ...change };
  app.marks = app.marks.filter((one) => one !== old);
  if (mark.choice || mark.paving) {
    app.marks.push(mark);
    await store.save("choices", mark);
  } else if (old) await store.remove("choices", old.id);
  applyMarks();
  if ("paving" in change) learn();
  changed();
}

function learn() {
  app.roughness = estimate(network, app.rides, app.gears, app.corrections);
  streetsStale = true;
}

// Something changed that can change routes and colours.
function changed() {
  streetsStale = true;
  if (app.view !== "none") drawStreets();
  if (app.screen === "route") planRoutes({ quietly: true });
}

function drawStreets() {
  if (!streetsStale) return;
  map.getSource("streets").setData(streetShapes(network, app.roughness, planner, { ...wishes(), felt: feel(gear()) }));
  streetsStale = false;
}

// ---------------------------------------------------------------- your ride

// The app wears the colour of what you ride.
function dress() {
  const { main } = lookOf(gear());
  document.documentElement.style.setProperty("--ride", main);
  document.documentElement.style.setProperty("--on-ride", readableOn(main));
  map.setPaintProperty("yours", "line-color", main);
  fill(rider.getElement(), sideView(gear()));
  if (app.screen === "home") strip.show({ gear: gear() });
}

function pick(chosen, from = "") {
  app.mode = GEAR_KINDS[chosen.kind].mode;
  app.using[app.mode] = chosen.id;
  store.saveSetting("mode", app.mode).catch(problem);
  store.saveSetting("using", app.using).catch(problem);
  dress();
  if (app.screen === "home") showHome();
  if (from && !calm()) {                         // roll in from the side you swiped to
    $("strip").classList.remove("from-left", "from-right");
    void $("strip").offsetWidth;
    $("strip").classList.add("from-" + from);
  }
  changed();
}

function nextRide(step) {
  const k = app.gears.indexOf(gear());
  pick(app.gears[(k + step + app.gears.length) % app.gears.length], step > 0 ? "right" : "left");
}

// ---------------------------------------------------------------- the dock

function go(screen) {
  app.screen = screen;
  document.body.dataset.screen = screen;
}

const round = (label, sign, onclick, extra = "") => make("button", { class: "round " + extra, "aria-label": label, title: label, onclick }, sign);

function showHome() {
  if (app.screen === "arrived") showRides(app.showRides);
  go("home");
  app.from = app.to = app.blocked = null;
  app.options = [];
  drawRoute();
  strip.show({ gear: gear() });
  const several = app.gears.length > 1;
  fill($("dock-body"),
    make("div", { class: "whose" }, several && round("Previous ride", SIGNS.left(), () => nextRide(-1)),
      make("button", { class: "name", onclick: () => openGarage() }, gear().name),
      several && round("Next ride", SIGNS.right(), () => nextRide(1))),
    make("button", { class: "where", onclick: () => openSearch("to") }, "Where to?"),
    make("div", { class: "row" }, make("button", { onclick: () => roll().catch(problem) }, "Just ride"), make("button", { onclick: () => openGarage() }, "Garage")));
}

const minutes = (seconds) => Math.max(1, Math.round(seconds / 60)) + " min";
const NEVER_NAMES = { ...Object.fromEntries(NEVERS.map(({ id, label }) => [id, '"' + label.toLowerCase() + '"'])),
  rough: "the roughness limit", marked: "a street you marked as never" };

// One wish turned up, everything else as you like it. Only offered when it really gives more of it.
const TURNS = [
  { id: "quiet", label: "Quieter", modes: ["skate", "walk", "bike"], better: (a, b) => a.cars < b.cars - 0.02,
    turn: (prefs) => { prefs.sliders.cars = -10; prefs.sliders.crossings = -8; } },
  { id: "smooth", label: "Smoother", modes: ["skate", "bike"], better: (a, b) => a.rough < b.rough - 0.15,
    turn: (prefs) => { prefs.ground = { target: 0, matters: 10 }; } },
  { id: "green", label: "Greener", modes: ["skate", "walk", "bike"], better: (a, b) => a.green > b.green + 0.05,
    turn: (prefs) => { prefs.sliders.green = 10; } },
];

// Works out your route and what else you could choose. quietly: the ends did not change.
function planRoutes({ quietly = false } = {}) {
  const before = quietly ? app.options[app.chosen]?.id : null;
  const [from, to] = [planner.snap(app.from.point, app.mode), planner.snap(app.to.point, app.mode)];
  const result = from && to ? planner.plan(from, to, wishes()) : { problem: "There is no street near " + (from ? "the end" : "the start") + " in this area." };
  if (result.problem) {
    say(result.problem, 7);
    return showHome();
  }
  const { shortest, yours, blockedBy } = result;
  app.blocked = blockedBy ?? null;
  app.options = [];
  const add = (option) => { if (!app.options.some((one) => sameRoute(one.route, option.route))) app.options.push(option); };
  if (yours) {
    add({ id: "mine", label: "My way", route: yours, strength: result.strength, tooLong: result.tooLong });
    for (const { id, label, modes, better, turn } of TURNS) {
      if (!modes.includes(app.mode)) continue;
      const prefs = structuredClone(app.prefs[app.mode]);
      delete prefs.level;
      turn(prefs);
      prefs.detour = Math.max(prefs.detour, 50);
      const other = planner.plan(from, to, wishes(prefs));
      if (other.yours && !other.tooLong && better(other.yours, yours)) add({ id, label, route: other.yours, strength: other.strength, prefs });
    }
  }
  add({ id: "short", label: app.mode === "bike" ? "Fastest" : "Shortest", route: shortest });
  app.shortest = shortest;
  app.chosen = Math.max(0, app.options.findIndex((one) => one.id === before));
  go("route");
  showRoute();
  if (!quietly) { fitRoute(); strip.play(); }
}

function describeSegment({ street, place, onFoot, ground, rough, traffic, dark }) {
  const feels = rough < 2 ? "very smooth" : rough < 3.5 ? "smooth" : rough < 5 ? "a bit bumpy" : rough < 7 ? "rough" : "very rough";
  const what = { smooth: "", bricks: "bricks or tiles", loose: "loose ground", unknown: "surface unknown" }[ground];
  return make("span", {}, make("b", {}, network.name(street) ?? "Unnamed " + place), " ",
    [onFoot && "get off and walk", feels, what, traffic >= BUSY ? "busy" : traffic > 0.35 ? "some cars" : traffic > 0 && "calm", dark && "no light"].filter(Boolean).join(", "));
}

const segmentAt = (part) => {
  const { segments, metres } = route();
  let left = part * metres;
  return segments.find((one) => (left -= one.metres) <= 0) ?? segments.at(-1);
};

function pointAt(part) {
  const { line } = route();
  const option = app.options[app.chosen];
  option.passed ??= line.reduce((sums, point, k) => { sums.push(k ? sums[k - 1] + metresBetween(line[k - 1], point) : 0); return sums; }, []);
  const target = part * option.passed.at(-1);
  const k = Math.max(1, option.passed.findIndex((sum) => sum >= target));
  const share = Math.max(0, Math.min(1, (target - option.passed[k - 1]) / (option.passed[k] - option.passed[k - 1] || 1)));
  return [0, 1].map((axis) => line[k - 1][axis] + share * (line[k][axis] - line[k - 1][axis]));
}

// Called while your ride moves along the strip: it moves along the map too.
function onStrip(part, playing) {
  if (!route()) return;
  rider.setLngLat(pointAt(part));
  if (!playing) tell(part);
}
function tell(part) {
  const here = segmentAt(part);
  fill($("tells"), describeSegment(here));
  strip.range.setAttribute("aria-valuetext", $("tells").textContent);
}

function drawRoute() {
  const mine = route();
  show("others", app.options.filter((_, k) => k !== app.chosen).map((option) => lineShape(option.route.line)));
  show("yours", mine ? [lineShape(mine.line)] : []);
  show("ends", mine ? [pointShape(mine.line.at(-1), { end: "to" })] : []);
  if (mine) rider.setLngLat(mine.line[0]).addTo(map);
  else if (!recorder) rider.remove();
}

function showRoute() {
  const option = app.options[app.chosen], mine = option.route;
  drawRoute();
  strip.show({ gear: gear(), segments: mine.segments, part: 0, drag: true });
  const why = option.id === "short" ? [] : reasons(mine, app.shortest);
  const isShortest = sameRoute(mine, app.shortest);
  const saved = app.routes.some((one) => one.id === option.saved);
  fill($("dock-body"),
    app.blocked && make("p", { class: "warning" }, "No route fits everything you never want. " + (app.blocked.length
      ? "There is one if you let go of " + app.blocked.map((id) => NEVER_NAMES[id]).join(", or ") + ". " : "More than one of them is in the way. ") + "This is the plain one."),
    option.tooLong && make("p", { class: "warning" }, "Longer than the detour you allow, because of what you never want."),
    make("p", { id: "tells" }, app.blocked ? "Drag along the street to see what it is like." : isShortest && option.id === "mine"
      ? "The " + (app.mode === "bike" ? "fastest" : "shortest") + " way already suits you best." : why[0] ? why[0] + "." : "Drag along the street to see what it is like."),
    make("div", { class: "options", role: "group", "aria-label": "Which way?" }, app.options.map((one, k) =>
      make("button", { "aria-pressed": String(k === app.chosen), onclick: () => { app.chosen = k; showRoute(); strip.play(1600); } },
        make("b", {}, one.label), make("span", {}, minutes(one.route.seconds)), make("small", {}, distance(one.route.metres))))),
    make("div", { class: "row go" }, make("button", { class: "main", onclick: () => roll().catch(problem) }, "Roll"),
      round(saved ? "Saved" : "Keep this route", SIGNS.heart(), () => saveRoute().catch(problem), saved ? "on" : "")),
    option.prefs && make("button", { class: "link", onclick: () => {
      app.prefs[app.mode] = structuredClone(option.prefs);
      savePreferences();
      say("From now on this is your way. You can change it in the garage.", 5);
      app.options[app.chosen].id = "mine";
      changed();
    } }, "Always take me the " + option.label.toLowerCase() + " way"),
    make("button", { class: "link", onclick: () => openDetails() }, "More about this route"));
  fill($("trip"), make("button", { onclick: () => openSearch("from") }, make("small", {}, "From"), " " + app.from.name),
    round("Swap start and end", SIGNS.swap(), () => { [app.from, app.to] = [app.to, app.from]; planRoutes(); }),
    make("button", { onclick: () => openSearch("to") }, make("small", {}, "To"), " " + app.to.name),
    round("Close this route", SIGNS.close(), () => showHome()));
}

const fitRoute = () => fitLine(app.options.flatMap((option) => option.route.line), 110);

function fitLine(lines, above = 50) {
  if (!lines.length) return;
  const box = lines.reduce((sum, point) => sum.extend(point), new maplibregl.LngLatBounds(lines[0], lines[0]));
  const wide = innerWidth >= 800;
  map.fitBounds(box, { padding: wide ? { top: 90, bottom: 50, left: 490, right: 70 } : { top: 100, left: 36, right: 60, bottom: $("dock").offsetHeight + above }, maxZoom: 17 });
}

// Crossing a street for ten metres is not a step worth reading.
function joinShort(parts) {
  const kept = [];
  for (const part of parts) {
    const last = kept.at(-1);
    if (last && (part.metres < 25 || (last.name === part.name && last.place === part.place && last.onFoot === part.onFoot))) last.metres += part.metres;
    else kept.push({ ...part });
  }
  return kept;
}

function openDetails() {
  const option = app.options[app.chosen], mine = option.route;
  const guess = Math.round((mine.guess / mine.metres) * 100), longer = mine.metres - app.shortest.metres;
  const base = "the " + (app.mode === "bike" ? "fastest" : "shortest") + " way";
  openSheet("details", (sheet) => fill(sheet,
    make("header", {}, make("h1", {}, option.label), round("Close", SIGNS.close(), closeSheet)),
    make("p", { class: "lead" }, distance(mine.metres) + ", " + minutes(mine.seconds)),
    option.id !== "short" && !sameRoute(mine, app.shortest) && [make("h3", {}, "Compared with " + base),
      make("ul", {}, make("li", {}, Math.abs(longer) < 5 ? "Just as long" : distance(Math.abs(longer)) + (longer > 0 ? " longer" : " shorter")),
        reasons(mine, app.shortest).map((text) => make("li", {}, text)))],
    option.strength < 1 && make("p", { class: "quiet" }, "Your wishes count a bit less here, to stay within the detour you allow."),
    guess >= 5 && make("p", { class: "quiet" }, "Roughness is a prediction for " + guess + "% of it."),
    make("h3", {}, "Street by street"), make("ol", {}, joinShort(mine.parts).map((part) =>
      make("li", {}, (part.name ?? "Unnamed " + part.place) + ", " + part.place + (part.onFoot ? " (get off and walk)" : "") + ", " + distance(part.metres))))));
}

async function saveRoute() {
  const option = app.options[app.chosen];
  if (option.saved) return;
  const kept = { id: crypto.randomUUID(), saved: Date.now(), mode: app.mode, from: app.from, to: app.to, metres: option.route.metres,
    line: option.route.line, prefs: structuredClone(option.prefs ?? app.prefs[app.mode]) };
  await store.save("routes", kept);
  app.routes.push(kept);
  option.saved = kept.id;
  showRoute();
  say("Kept. You find it under \"Where to?\".", 4);
}

function savePreferences() {
  store.saveSetting("preferences", app.prefs).catch(problem);
}

// ---------------------------------------------------------------- riding

let clock = null;
const time = (ms) => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");

const span = (seconds) => (seconds < 100 ? Math.round(seconds) + " seconds" : Math.round(seconds / 60) + " minutes");
const DARK_AFTER = 30000;      // ms without a touch, when you said the phone is in a pocket or a bag
let touched = 0, started = 0, warned = false, missedText = "";
const sayMissed = () => { if (missedText) say(missedText, 12); missedText = ""; };

async function roll() {
  if (recorder || roll.busy) return;
  roll.busy = true;
  allowSound();
  say("Waiting for GPS…");
  started = touched = Date.now();
  warned = false;
  try {
    recorder = await startRecorder({ mode: app.mode, gear: gear()?.id ?? null, carried: app.carried, stance: BOARDS.includes(gear().kind) ? app.stance : null }, {
      point: ridden, motion: (block) => store.save("motion", block).catch(problem), problem: (text) => say(text, 8),
      gone: () => play("lost"),
      back: (seconds) => { missedText = seconds > 3 ? "The screen was off for " + span(seconds) + ". That part of your ride is missing." : ""; if (!inPocket()) sayMissed(); play("back"); },
    });
  } finally { roll.busy = false; }
  navigator.storage?.persist?.().catch(() => {});      // ask the browser never to clean up your rides
  go("riding");
  showRides(true);
  strip.show({ gear: gear() });
  $("strip").classList.add("spinning");
  fill($("dock-body"),
    make("div", { class: "numbers" }, make("b", { id: "clock" }, "0:00"), make("b", { id: "ridden" }, "0 m")),
    make("p", { id: "tells" }, "The street appears here as you feel it."),
    make("p", { id: "health", role: "status" }),
    make("div", { class: "row go" }, make("button", { class: "main", onclick: () => arrive() }, "Stop"),
      make("button", { onclick: pocketed }, SIGNS.pocket(), "In my pocket")),
    make("button", { class: "link", id: "carried", onclick: openCarry }, "Phone: " + carryName(app.carried).toLowerCase()));
  clock = setInterval(tick, 1000);
  tick();
  if (!isKnown(app.carried)) openCarry();
}

function ridden(ride) {
  if (!app.rides.includes(ride)) app.rides.push(ride);
  if (ride.points.length === 1) say("");         // there is GPS now
  // Saved at every point, so a crash or an empty battery loses nothing.
  store.save("rides", ride).catch(problem);
  $("ridden").textContent = distance(rideMetres(ride));
  if (!inPocket()) showWhere(ride);              // nobody is looking; save the battery
}

function showWhere(ride) {
  drawRides();
  const here = ride.points.at(-1);
  if (!here) return;
  rider.setLngLat([here.lng, here.lat]).addTo(map);
  map.easeTo({ center: [here.lng, here.lat], zoom: Math.max(map.getZoom(), 16), offset: [0, -$("dock").offsetHeight / 2] });
  showGround(ride);
}

// Every second: is everything still being recorded?
function tick() {
  const { quiet, awake } = recorder.health(), now = Date.now(), first = !recorder.ride.points.length;
  const says = quiet > QUIET ? (first ? "Still looking for GPS. It works best under open sky." : "No GPS for " + span(quiet))
    : !awake && now - started > 4000 ? "Your phone may switch its screen off, and then recording stops. Is battery saver on?" : "";
  $("clock").textContent = time(now - started);
  $("health").textContent = says;
  $("health").classList.toggle("bad", Boolean(says));
  pocketSays(time(now - started), says || (first ? "Waiting for GPS" : $("ridden").textContent));
  // A tune when GPS stays away while nobody can see it. Once, until it is back.
  if (quiet > 45 && inPocket() && !warned) { warned = true; play("lost"); }
  if (quiet < QUIET) warned = false;
  if (isDark(app.carried) && !inPocket() && !app.sheet && now - touched > DARK_AFTER) pocketed();
}

const pocketed = () => {
  closeSheet();
  toPocket(() => { touched = Date.now(); if (recorder) { showWhere(recorder.ride); sayMissed(); } });
};

function openCarry() {
  const first = !isKnown(app.carried);
  openSheet("carry", (sheet) => showCarry(sheet, { carried: app.carried, stance: app.stance, board: BOARDS.includes(gear().kind), close: closeSheet,
    set(change) {
      // The first answer is about the whole ride; a phone that moves later on is only about the rest.
      const correction = "stance" in change || first;
      Object.assign(app, change);
      for (const [name, value] of Object.entries(change)) store.saveSetting(name, value).catch(problem);
      recorder?.about(change, correction || undefined);
      if (recorder) $("carried").textContent = "Phone: " + carryName(app.carried).toLowerCase();
    } }));
}

// While riding: along your route when you follow one, otherwise the ground your phone just felt.
function showGround(ride) {
  const here = ride.points.at(-1);
  if (route()) {
    const { line } = route();
    let best = Infinity, at = 0, passed = 0, total = 0;
    for (let k = 1; k < line.length; k++) {
      total += metresBetween(line[k - 1], line[k]);
      const off = metresBetween(line[k], [here.lng, here.lat]);
      if (off < best) { best = off; passed = total; }
    }
    at = passed / (total || 1);
    if (best < 80) {
      if (strip.segments !== route().segments) strip.show({ gear: gear(), segments: route().segments, part: at });
      strip.place(at);
      return tell(at);
    }
  }
  const last = ride.points.slice(-40);
  strip.show({ gear: gear(), part: 1, segments: last.map((point) => ({ metres: 1, rough: Math.min(10, (point.shake ?? 0) * 1.6), traffic: 0, green: 0, ground: "smooth" })) });
  const near = network.nearest([here.lng, here.lat], 25);
  $("tells").textContent = near ? network.name(near.street) ?? "Unnamed " + network.kind(near.street).replaceAll("_", " ") : "Off the map";
}

function arrive() {
  clearInterval(clock);
  outOfPocket();
  if (app.sheet) closeSheet();
  const ride = recorder.stop();
  recorder = null;
  $("strip").classList.remove("spinning");
  say("");
  if (ride.points.length < 2) {
    showRides(app.showRides);
    app.rides = app.rides.filter((one) => one !== ride);
    Promise.all([store.remove("rides", ride.id), store.removeMotion(ride.id)]).catch(problem);
    drawRides();
    say("Nothing recorded: no usable GPS.", 6);
    return showHome();
  }
  const count = () => app.roughness.state.reduce((sum, state) => sum + (state === 3), 0);
  const before = count();
  learn();
  const fresh = count() - before;
  const metres = rideMetres(ride), time = (ride.points.at(-1).time - ride.points[0].time) / 1000;
  const { missed, seconds } = pieces(ride);
  store.save("rides", ride).catch(problem);
  const way = (value, label) => make("button", { "aria-pressed": "false", onclick: (event) => {
    ride.riding = ride.riding === value ? null : value;
    for (const one of event.currentTarget.parentElement.children) one.setAttribute("aria-pressed", String(one === event.currentTarget && ride.riding === value));
    store.save("rides", ride).catch(problem);
  } }, label);
  showHome();
  changed();
  go("arrived");
  drawRides();
  fill($("dock-body"), make("h1", {}, "Nice one."),
    make("p", { class: "lead" }, distance(metres) + " in " + minutes(time) + " on " + gear().name + "."),
    seconds >= QUIET && make("p", { class: "warning" }, "Your phone recorded nothing for " + span(seconds) + (missed.length > 1 ? ", in " + missed.length + " pieces" : "") + ". On the map that is a dotted line."),
    make("p", {}, fresh ? "You felt " + fresh + " street" + (fresh === 1 ? "" : "s") + " for the first time. The app now knows how rough " + (fresh === 1 ? "it is." : "they are.")
      : "The ride is saved in your garage."),
    BOARDS.includes(gear().kind) && make("div", { class: "row stood", role: "group", "aria-label": "How did you stand?" }, way("usual", "My usual stance"), way("switch", "Rode switch")),
    make("button", { class: "main", onclick: () => showHome() }, "Done"),
    make("button", { class: "link", onclick: () => openIdeas(ride) }, "How was it? Leave a note for the maker"));
  fitLine(ride.points.map(at));
}

// ---------------------------------------------------------------- sheets

function openSheet(name, draw, tall = false) {
  const again = app.sheet === name;
  app.sheet = name;
  const sheet = $("sheet");
  sheet.dataset.name = name;
  sheet.classList.toggle("tall", tall);
  sheet.hidden = false;
  draw(sheet);
  if (!again) { sheet.scrollTop = 0; sheet.focus({ preventScroll: true }); }
}

function closeSheet() {
  if (app.sheet === "welcome") return;
  app.sheet = null;
  $("sheet").hidden = true;
  fill($("sheet"));
  show("chosen", []);
}

const openIdeas = (ride) => openSheet("ideas", (sheet) => showIdeas(sheet, app, ride), true);
const openGarage = () => openSheet("garage", (sheet) => showGarage(sheet, app), true);

function openWelcome() {
  openSheet("welcome", (sheet) => fill(sheet, make("h1", {}, "What do you ride?"),
    make("p", { class: "lead" }, "The map gets to know your streets through your wheels."),
    kindPicker(async (kind) => {
      const { mode, label, ...specs } = GEAR_KINDS[kind];
      const first = { id: crypto.randomUUID(), kind, name: kind === "shoes" ? "On foot" : "My " + label.toLowerCase(), ...specs };
      app.gears = kind === "shoes" ? [first] : [first, FIRST_GEAR.find((one) => one.kind === "shoes")];
      await store.saveSetting("gears", app.gears);
      app.sheet = null;
      closeSheet();
      learn();
      pick(first, "left");
    })), true);
}

function openLens() {
  const tick = (layer, label, on, set) => make("label", { class: "check" }, make("input", { type: "checkbox", checked: on,
    onchange: (event) => { set?.(event.target.checked); map.setLayoutProperty(layer, "visibility", event.target.checked ? "visible" : "none"); } }), label);
  const shown = (layer) => map.getLayoutProperty(layer, "visibility") !== "none";
  openSheet("lens", (sheet) => fill(sheet,
    make("header", {}, make("h1", {}, "See the city"), round("Close", SIGNS.close(), closeSheet)),
    make("div", { class: "lenses" }, Object.entries(VIEWS).map(([id, { label, steps }]) => make("button", { "aria-pressed": String(app.view === id),
      onclick: () => { chooseView(id); closeSheet(); } },
      make("span", { class: "bars" }, (steps.length ? steps : [["", "#ffffff"]]).map(([, colour]) => make("i", { style: "background:" + colour }))), label))),
    tick("skate", "Skate places", shown("skate")), tick("spots", "My notes and photos", shown("spots")),
    tick("rides", "My rides", shown("rides"), (on) => { app.showRides = on; showRides(on); }),
    make("label", { class: "check" }, make("input", { type: "checkbox", checked: app.satellite, onchange: (event) => {
      app.satellite = event.target.checked;
      showAerial(map, app.satellite);
      store.saveSetting("satellite", app.satellite).catch(problem);
    } }), "Satellite photo"),
    make("p", { class: "quiet" }, "The photo comes from PDOK, the map service of the Dutch government. While it is on, they can see which part of the city you look at. It needs internet.")));
}

function chooseView(view) {
  app.view = view;
  if (view !== "none") drawStreets();
  colourBy(map, view);
  const { label, steps } = VIEWS[view];
  $("legend").hidden = !steps.length;
  fill($("legend"), make("header", {}, make("b", {}, label), round("Back to just the map", SIGNS.close(), () => chooseView("none"))),
    steps.map(([name, colour]) => make("div", {}, make("i", { style: "background:" + colour }), name)));
}

// ---------------------------------------------------------------- start and end

const shortcut = (sign, name, about, onclick) => make("li", {}, make("button", { onclick }, sign, make("span", {}, make("b", {}, name), " ", make("small", {}, about))));

function openSearch(end, note) {
  const list = make("ul", { class: "found" });
  const { lng, lat } = map.getCenter();
  const near = app.from?.point ?? [lng, lat];
  const suggest = () => fill(list,
    shortcut(SIGNS.pin(), "Point at the map", "tap where you mean", () => {
      closeSheet();
      app.picking = end;
      say(end === "to" ? "Tap where you want to go." : "Tap where you start.");
    }),
    end === "to" && app.routes.slice(-3).reverse().map((kept) => shortcut(SIGNS.heart(), kept.to.name, "from " + kept.from.name, () => openRoute(kept))),
    skatePlaces.map((place) => ({ place, metres: metresBetween(near, place.point) })).sort((a, b) => a.metres - b.metres).slice(0, 5)
      .map(({ place, metres }) => shortcut(SIGNS.ramp(), place.name, distance(metres) + " away", () => setEnd(end, place))));
  const input = make("input", { placeholder: "Street, address or place", "aria-label": end === "to" ? "Where to?" : "Where from?", autocomplete: "off", enterkeyhint: "go",
    oninput: () => {
      if (input.value.trim().length < 2) return suggest();
      const found = search.find(input.value);
      fill(list, found.length ? found.map((place) => shortcut(SIGNS.pin(), place.name, place.about.replaceAll("_", " "), () => setEnd(end, place)))
        : make("li", { class: "quiet" }, "Nothing found for this in " + app.info.name + "."));
    },
    onkeydown: (event) => {
      if (event.key !== "Enter") return;
      const [first] = search.find(input.value);
      if (first) setEnd(end, first);
    } });
  openSheet("search-" + end, (sheet) => fill(sheet,
    make("header", {}, make("h1", {}, end === "to" ? "Where to?" : "Where from?"), round("Close", SIGNS.close(), closeSheet)),
    note && make("p", {}, note), input, list), true);
  suggest();
  input.focus();
}

function setEnd(end, place) {
  app[end] = { name: place.name, point: place.point };
  app.picking = null;
  say("");
  closeSheet();
  if (!app.to) return openSearch("to");
  if (app.from) return planRoutes();
  findMe().then((here) => {
    if (app.from || !app.to) return;             // you chose something else in the meantime
    if (here.point) setEnd("from", { name: "Here", point: here.point });
    else openSearch("from", here.why);
  }).catch(problem);
}

// Where you are, or why the app does not know.
function findMe() {
  say("Looking for you…");
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(({ coords }) => {
    say("");
    const point = [coords.longitude, coords.latitude];
    resolve(network.nearest(point, 500) ? { point } : { why: "You are outside " + app.info.name + " right now, so choose where to start." });
  }, () => { say(""); resolve({ why: "Your phone did not say where you are, so choose where to start." }); }, { enableHighAccuracy: true, timeout: 8000 }));
}

function openRoute(kept) {
  closeSheet();
  const fitting = GEAR_KINDS[gear().kind].mode === kept.mode ? gear() : app.gears.find((one) => GEAR_KINDS[one.kind].mode === kept.mode);
  if (!fitting) return say("There is nothing in your garage for this route any more.", 6);
  if (fitting !== gear()) pick(fitting);
  app.prefs[app.mode] = structuredClone(kept.prefs);
  savePreferences();
  [app.from, app.to] = [kept.from, kept.to];
  planRoutes();
}

// What the garage may ask of the app.
Object.assign(app, {
  gear, pick, dress, closeSheet, openRoute, openIdeas,
  openShared: (content) => openSheet("shared", (sheet) => showShared(sheet, app, content), true),
  // Somebody else's rides, until the page is opened again. They are not saved.
  showTheirs(rides) {
    closeSheet();
    const lines = rides.map((ride) => ride.points.map((point) => [point.lng, point.lat]));
    show("rides", rideShapes(rides.map((ride) => ({ ...ride, points: ride.points.map((point) => ({ time: 0, ...point })) }))));
    showRides(true);
    const box = lines.flat().reduce((sum, point) => sum.extend(point), new maplibregl.LngLatBounds(lines[0][0], lines[0][0]));
    map.fitBounds(box, { padding: { top: 60, left: 40, right: 60, bottom: innerWidth >= 800 ? 60 : $("dock").offsetHeight + 30 }, maxZoom: 16 });
  },
  async gearChanged() {
    await store.saveSetting("gears", app.gears);
    learn();
    dress();
    if (app.screen === "home") showHome();
    changed();
  },
  async addGear(kind) {
    const { mode, label, ...specs } = GEAR_KINDS[kind];
    const added = { id: crypto.randomUUID(), kind, name: kind === "shoes" ? "On foot" : "My " + label.toLowerCase(), ...specs };
    app.gears.push(added);
    if (suggestedLimits(added).unpaved && !app.prefs[mode].never.unpaved) say("Tip: with these wheels, switch on \"Never: unpaved ground\".", 6);
    await app.gearChanged();
    pick(added, "right");
  },
  async removeGear(removed) {
    if (!confirm("Remove " + removed.name + "? Rides you made with it stay.")) return;
    app.gears = app.gears.filter((one) => one !== removed);
    pick(gear());
    await app.gearChanged();
    openGarage();
  },
  async removeItem(kind, item) {
    if (!confirm("Delete this?")) return;
    await store.remove(kind, item.id);
    app[kind] = app[kind].filter((one) => one !== item);
    if (kind === "rides") { await store.removeMotion(item.id); learn(); drawRides(); }
    changed();
  },
  showRide(ride) {
    closeSheet();
    app.showRides = true;
    showRides(true);
    if (ride.points.length) map.flyTo({ center: [ride.points[0].lng, ride.points[0].lat], zoom: 16 });
  },
  preferencesChanged() { savePreferences(); changed(); },
  // Your route with the preferences of this moment, or null: for "what if" next to the sliders.
  tryRoute() {
    if (!app.from || !app.to) return null;
    const [from, to] = [planner.snap(app.from.point, app.mode), planner.snap(app.to.point, app.mode)];
    return from && to ? planner.plan(from, to, wishes()).yours ?? null : null;
  },
});

// ---------------------------------------------------------------- tapping the map

function cardActions(point, name, again) {
  return {
    close: closeSheet, end: (end) => { if (app.screen === "home") app.from = app.to = null; setEnd(end, { name, point }); },
    note: () => askForSpot(point), place: openPlace,
    removeSpot: async (spot) => {
      if (!confirm("Delete " + spot.name + "?")) return;
      await store.remove("spots", spot.id);
      app.spots = app.spots.filter((one) => one !== spot);
      drawSpots();
      again();
    },
  };
}

function openStreet(street, point) {
  const again = () => openStreet(street, point);
  openSheet("street", (sheet) => showStreet(sheet, { network, roughness: app.roughness, felt: feel(gear()), street, point,
    choice: app.choices.get(street), corrected: app.corrections.get(street), spots: app.spots, skatePlaces,
    rides: ridesOn(network, app.rides, street), satellite: app.satellite,
    actions: { ...cardActions(point, network.name(street) ?? "Place on the map", again),
      ride: app.showRide, photo: (file) => photoOf(file, point, network.name(street) ?? "This street").then(again).catch(problem),
      mark: (choice) => markStreet(street, { choice }).then(again).catch(problem),
      correct: (paving) => markStreet(street, { paving }).then(again).catch(problem) } }));
  show("chosen", [lineShape(network.line(street))]);
}

function openPlace(place) {
  show("chosen", []);
  openSheet("place", (sheet) => showPlace(sheet, { place, sources: app.info.sources, actions: cardActions(place.point, place.name, () => openPlace(place)) }));
  map.easeTo({ center: place.point, offset: [0, innerWidth >= 800 ? 0 : -$("sheet").offsetHeight / 2] });
}

function onTap({ point: { x, y }, lngLat }) {
  const at = [lngLat.lng, lngLat.lat];
  const metresPerPixel = (156543 * Math.cos((lngLat.lat * Math.PI) / 180)) / 2 ** (map.getZoom() + 1);
  const near = (layer) => map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], { layers: [layer] })[0]?.properties;
  const place = near("skate"), spot = near("spots");
  if (app.picking) {
    if (place) return setEnd(app.picking, skatePlaces[place.k]);
    const street = network.nearest(at, 300);
    return street ? setEnd(app.picking, { name: network.name(street.street) ?? "Place on the map", point: at }) : say("There is no street there. Tap a bit closer to one.");
  }
  if (spot) {
    const found = app.spots.find((one) => one.id === spot.id);
    show("chosen", []);
    return openSheet("place", (sheet) => showPlace(sheet, { spot: found, sources: app.info.sources, actions: cardActions([found.lng, found.lat], found.name, closeSheet) }));
  }
  if (place) return openPlace(skatePlaces[place.k]);
  const found = network.nearest(at, Math.max(5, 14 * metresPerPixel));
  if (found) openStreet(found.street, found.point); else closeSheet();
}

// ---------------------------------------------------------------- your notes, photos and rides

let spotAt = null;
function askForSpot(point) {
  spotAt = point;
  $("spot-dialog").showModal();
}

// Redrawing the photo makes it smaller and drops its hidden data, such as where it was taken.
async function shrinkPhoto(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = make("canvas", { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
}

async function photoOf(file, point, name) {
  const spot = { id: crypto.randomUUID(), added: Date.now(), lng: point[0], lat: point[1], name, kind: "Photo", notes: "", photo: await shrinkPhoto(file) };
  await store.save("spots", spot);
  app.spots.push(spot);
  drawSpots();
}

async function saveSpot(event) {
  event.preventDefault();
  const form = new FormData(event.target), file = form.get("photo");
  try {
    const spot = { id: crypto.randomUUID(), added: Date.now(), lng: spotAt[0], lat: spotAt[1], name: form.get("name"), kind: form.get("kind"),
      notes: form.get("notes"), photo: file?.size ? await shrinkPhoto(file) : null };
    await store.save("spots", spot);
    app.spots.push(spot);
    event.target.reset();
    $("spot-dialog").close();
    drawSpots();
    closeSheet();
    say("Saved on this device.", 3);
  } catch (error) { alert("Could not save this: " + error.message); }
}

const drawSpots = () => show("spots", app.spots.map((spot) => pointShape([spot.lng, spot.lat], { id: spot.id })));
const rideShapes = (rides) => rides.flatMap((ride) => {
  const { ridden, missed } = pieces(ride);
  return [...ridden.map((line) => lineShape(line)), ...missed.map((line) => lineShape(line, { missed: true }))];
});
const drawRides = () => show("rides", rideShapes(app.rides));
const showRides = (on) => { for (const layer of ["rides", "rides-missed"]) map.setLayoutProperty(layer, "visibility", on ? "visible" : "none"); };

// ---------------------------------------------------------------- the page

function connectPage() {
  connectPocket();
  document.addEventListener("pointerdown", () => { touched = Date.now(); });
  $("spot-form").onsubmit = saveSpot;
  $("cancel-spot").onclick = () => $("spot-dialog").close();
  $("lens").append(SIGNS.layers());
  $("lens").onclick = openLens;
  map.on("click", onTap);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || $("spot-dialog").open) return;
    if (app.sheet) closeSheet();
    else if (app.picking) { app.picking = null; say(""); }
  });
  // Swipe your ride to take the next one, tap it to open the garage.
  let from = null;
  $("strip").onpointerdown = (event) => { from = app.screen === "home" ? event.clientX : null; };
  $("strip").onpointerup = (event) => {
    if (from === null) return;
    const moved = event.clientX - from;
    from = null;
    if (Math.abs(moved) < 10) openGarage();
    else if (Math.abs(moved) > 40 && app.gears.length > 1) nextRide(moved < 0 ? 1 : -1);
  };
  // The map's own buttons and credits stay above the dock.
  new ResizeObserver(() => document.documentElement.style.setProperty("--dock", $("dock").offsetHeight + "px")).observe($("dock"));
}

async function start() {
  say("Getting Groningen ready…");
  const pack = await loadPack(AREA, (part) => say("Getting the map ready: " + Math.round(part * 100) + "%"));
  [app.rides, app.spots, app.marks, app.routes, app.ideas] = await Promise.all(["rides", "spots", "choices", "routes", "ideas"].map(store.all));
  const gears = await store.readSetting("gears", null), mode = await store.readSetting("mode", null), saved = await store.readSetting("preferences", null);
  const isNew = !gears && !mode && !saved && !app.rides.length;
  app.gears = gears ?? structuredClone(FIRST_GEAR);
  app.using = await store.readSetting("using", {});
  app.mode = mode ?? "skate";
  app.carried = fromBefore(await store.readSetting("carried", "pocket"));
  app.stance = await store.readSetting("stance", null);
  app.satellite = await store.readSetting("satellite", false);
  for (const one of Object.keys(MODES)) app.prefs[one] = saved?.[one] ?? firstPreferences(one);

  app.info = pack.info;
  app.megabytes = pack.megabytes;
  network = new Network(pack.network, pack.info);
  planner = new Planner(network);
  search = new Search(pack);
  applyMarks();
  learn();
  const { places } = pack.places;
  skatePlaces = places.sport.flatMap((sport, i) => (/skateboard|roller_skating/.test(sport ?? "") ? [{ name: places.name[i] ?? "Skate spot",
    about: places.kind[i], details: places.details[i], source: places.source[i], point: [places.lon[i] / 1e6, places.lat[i] / 1e6] }] : []));

  map = makeMap(pack);
  await new Promise((resolve) => map.once("load", resolve));
  rider = new maplibregl.Marker({ element: make("div", { class: "badge" }) });
  strip = new Strip($("strip"), onStrip);
  app.mode = GEAR_KINDS[gear().kind].mode;       // the garage may hold nothing for the last mode
  // The credits of the map are open at first and fold up behind their button.
  setTimeout(() => document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"), 6000);
  connectPage();
  $("dock").hidden = $("lens").hidden = false;
  drawStreets();
  dress();
  showHome();
  drawSpots();
  drawRides();
  show("skate", skatePlaces.map((place, k) => pointShape(place.point, { k })));
  say("");
  if (app.satellite) showAerial(map, true);
  if (isNew) openWelcome();
  loadLooks(AREA, network).catch((error) => console.warn("No street photos:", error.message));
  // For trying things out in the browser's console.
  window.skatemap = { app, map, network, planner, search, openStreet, setEnd, chooseView };
}

start().catch((error) => { console.error(error); say("The app could not start: " + error.message); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((error) => console.warn("No offline start:", error.message));

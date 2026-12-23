// Riding: the screen shows only the map, the street from the side, and Stop. The recording itself is in js/recorder.js.

import { network, after } from "./city.js";
import { drawSide, rider, stand } from "./side.js";
import { closeSheet, isOpen, openSheet } from "./sheet.js";
import * as store from "../store.js";
import { startRecorder } from "../recorder.js";
import { QUIET, rideMetres } from "../ride.js";
import { allowSound, play } from "../sound.js";
import { connectPocket, inPocket, outOfPocket, pocketSays, toPocket } from "../pocket.js";
import { carryName, fromBefore, isDark, isKnown, showCarry } from "../carry.js";
import { BOARDS, SIGNS } from "../drawings.js";
import { GEAR_KINDS } from "../gear.js";
import { $, fill, make, say } from "../page.js";
import { distance } from "../routes.js";
import { metresBetween } from "../network.js";

const DARK_AFTER = 30000;      // ms without a touch, when you said the phone is in a pocket or a bag
const ON_ROUTE = 80;           // metres
const time = (ms) => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
export const span = (seconds) => (seconds < 100 ? Math.round(seconds) + " seconds" : Math.round(seconds / 60) + " minutes");
const problem = (error) => { console.error(error); say("Something could not be saved: " + error.message, 10); };

let recorder = null, busy = false, clock = null, started = 0, touched = 0, warned = false, missed = "", how = null, land = null, mine = null;
let carried = fromBefore(store.read("carried", "pocket")), stance = store.read("stance", null);
export const isRolling = () => recorder !== null || busy;

// how: { gear, way() gives the route or null, moved(ride) after every point, done(ride or null),
// flag(ride, seconds without GPS) when you want to say something about this place }
export async function start(about) {
  if (isRolling()) return;
  busy = true; how = about; missed = ""; warned = false; started = touched = Date.now();
  allowSound();
  say("Waiting for GPS…");
  const { gear } = how, mode = GEAR_KINDS[gear.kind].mode;
  try {
    recorder = await startRecorder({ mode, gear: gear.id, carried, stance: BOARDS.includes(gear.kind) ? stance : null }, {
      point: ridden, motion: (block) => store.save("motion", block).catch(problem), problem: (text) => say(text, 8), gone: () => play("lost"),
      back: (seconds) => { missed = seconds > 3 ? "The screen was off for " + span(seconds) + ". That part of your ride is missing." : ""; if (!inPocket()) sayMissed(); play("back"); },
    });
  } finally { busy = false; }
  navigator.storage?.persist?.().catch(() => {});        // ask the browser never to clean up your rides
  document.body.classList.add("rolling");
  mine = rider(gear);
  fill($("roll"), make("div", { class: "scene" }, make("canvas", { id: "roll-side" }), mine),
    make("div", { class: "numbers" }, make("b", { id: "clock" }, "0:00"), make("b", { id: "ridden" }, "0 m")),
    make("p", { id: "tells" }, "The street appears here as you feel it."), make("p", { id: "health", role: "status" }),
    make("button", { class: "flag", id: "flag", onclick: () => how.flag(recorder.ride, recorder.health().quiet) }, SIGNS.flag(), "Flag"),
    make("div", { class: "row grow" }, make("button", { class: "main", id: "stop", onclick: stop }, "Stop"), make("button", { onclick: pocketed }, "In my pocket")),
    make("button", { class: "back", id: "carried", onclick: askCarry }, "Phone: " + carryName(carried).toLowerCase()));
  $("roll").hidden = false;
  ground(recorder.ride);
  clock = setInterval(tick, 1000);
  tick();
  if (!isKnown(carried)) askCarry();
}

const sayMissed = () => { if (missed) say(missed, 12); missed = ""; };
function ridden(ride) {
  if (ride.points.length === 1) say("");                 // there is GPS now
  store.save("rides", ride).catch(problem);              // at every point, so a crash or an empty battery loses nothing
  $("ridden").textContent = distance(rideMetres(ride));
  if (!inPocket()) look(ride);                           // nobody is looking; save the battery
}
function look(ride) { how.moved(ride); ground(ride); }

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
  if (isDark(carried) && !inPocket() && !isOpen() && now - touched > DARK_AFTER) pocketed();
}
function pocketed() { closeSheet(); toPocket(() => { touched = Date.now(); if (recorder) { look(recorder.ride); sayMissed(); } }); }

function askCarry() {
  const first = !isKnown(carried);
  openSheet((sheet) => showCarry(sheet, { carried, stance, board: BOARDS.includes(how.gear.kind), close: closeSheet, set(change) {
    // The first answer is about the whole ride; a phone that moves later on is only about the rest.
    const whole = "stance" in change || first;
    if (change.carried) carried = change.carried; if (change.stance) stance = change.stance;
    for (const [name, value] of Object.entries(change)) store.keep(name, value);
    recorder?.about(change, whole || undefined);
    if (recorder) $("carried").textContent = "Phone: " + carryName(carried).toLowerCase();
  } }));
}

// ---------------------------------------------------------------- the street under you

// How far along the route you are, and how far beside it, in metres.
function placeOn(points, at) {
  const wide = Math.cos((at[1] * Math.PI) / 180), flat = ([x, y]) => [(x - at[0]) * 111320 * wide, (y - at[1]) * 111320];
  let off = Infinity, head = 0;
  for (let k = 1; k < points.length; k++) {
    const [a, b] = [flat(points[k - 1][0]), flat(points[k][0])], [dx, dy] = [b[0] - a[0], b[1] - a[1]], part = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1)));
    const far = Math.hypot(a[0] + dx * part, a[1] + dy * part); if (far < off) { off = far; head = points[k - 1][1] + (points[k][1] - points[k - 1][1]) * part; }
  }
  return { off, head };
}
const under = new WeakMap(), streetAt = (point) => { if (!under.has(point)) under.set(point, network.nearest([point.lng, point.lat], 25)?.street ?? -1); return under.get(point); };
const feels = (rough) => (rough < 2 ? "very smooth" : rough < 3.5 ? "smooth" : rough < 5 ? "a bit bumpy" : rough < 7 ? "rough" : "very rough");

// Along your route when you follow one, otherwise the ground your phone just felt.
function ground(ride) {
  const here = ride.points.at(-1), way = how.way(); let track = null, head = 0;
  if (way) { const { off, head: at } = here ? placeOn(way.points, [here.lng, here.lat]) : { off: 0, head: 0 }; if (off < ON_ROUTE) { track = way; head = at; } }
  if (!track) {
    const last = ride.points.slice(-40), segments = last.slice(1).map((point, k) => ({ metres: metresBetween([last[k].lng, last[k].lat], [point.lng, point.lat]), rough: Math.min(10, (point.shake ?? 0) * 1.6), street: streetAt(point), traffic: 0, green: 0 }));
    if (!segments.length) segments.push({ metres: 10, rough: 1, street: here ? streetAt(here) : -1, traffic: 0, green: 0 });
    const metres = segments.reduce((sum, one) => sum + one.metres, 0); track = { segments, metres, heights: [0, 0] }; head = metres;
  }
  land = drawSide($("roll-side"), track, 46); stand(mine, land, head);
  if (!here) return;
  let left = head; const now = track.segments.find((one) => (left -= one.metres) <= 0) ?? track.segments.at(-1);
  $("tells").textContent = now.street < 0 ? "Off the map" : (network.name(now.street) ?? "A path without a name") + ", " + feels(track === way ? now.rough : after.value[now.street]);
}

function stop() {
  clearInterval(clock); outOfPocket(); closeSheet(); say("");
  const ride = recorder.stop(); recorder = null;
  document.body.classList.remove("rolling"); $("roll").hidden = true; fill($("roll"));
  if (ride.points.length < 2) {
    Promise.all([store.remove("rides", ride.id), store.removeMotion(ride.id)]).catch(problem);
    say("Nothing recorded: no usable GPS.", 6);
    return how.done(null);
  }
  store.save("rides", ride).catch(problem);
  how.done(ride);
}
connectPocket();
document.addEventListener("pointerdown", () => { touched = Date.now(); });

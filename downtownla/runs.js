// What a ride was: just a ride, a route to do again or to share, or a run: one stretch that you repeat, with your own times next to each other.
// Only your own times. No rankings, and nobody else sees them. The recording itself stays as it is; this only says what it was.
import * as store from "./app/js/store.js";
import * as phone from "./app/js/guide/city.js";
import { distance } from "./app/js/routes.js";
import { at, isHole, rideMetres } from "./app/js/ride.js";
import * as W from "./world.js";
import * as data from "./ridedata.js";
import * as journey from "./journey.js";
import * as sharing from "./sharing.js";
import * as howItWas from "./howitwas.js";
import * as recording from "./recording.js";

const { CITY, toMap } = W, { metresBetween } = phone; let ui = null, really = null;
const as = store.read("atlas-rides-as", {}), runs = store.read("atlas-runs", []), keepAs = () => store.keep("atlas-rides-as", as), keepRuns = () => store.keep("atlas-runs", runs);
export const nameOf = (id) => as[id]?.name || null, kindOf = (id) => as[id]?.as ?? "ride", mine = () => runs.filter((one) => one.city === CITY);
export const forget = (id) => { delete as[id]; keepAs(); howItWas.forget(id); };
const NEAR = 25, long = (points) => { const out = [0]; for (let k = 1; k < points.length; k++) out.push(out[k - 1] + metresBetween(at(points[k - 1]), at(points[k]))); return out; };
const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"), dayOf = (t) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

// Every time a ride went over a stretch: from its start to its end, over about the same way, without a hole. Gives seconds.
export function passes(run, ride) {
  const { points } = data.asFixed(ride), sum = long(points), out = []; let k = 0; const [w, s, e, n] = run.box; if (!points.some((p) => p.lng > w && p.lng < e && p.lat > s && p.lat < n)) return out;
  const closest = (from, to, spot) => { let best = null, least = NEAR; for (let i = from; i < to; i++) { const d = metresBetween(at(points[i]), spot); if (d < least) { least = d; best = i; } else if (best !== null && d > NEAR) break; } return best; };
  while (k < points.length) {
    const a = closest(k, points.length, run.from); if (a === null) break; let b = null, hole = false;
    for (let i = a + 1; i < points.length && sum[i] - sum[a] < run.metres * 1.35; i++) { if (isHole(points[i - 1], points[i])) { hole = true; break; } if (sum[i] - sum[a] > run.metres * 0.7 && metresBetween(at(points[i]), run.to) < NEAR) { b = closest(i, points.length, run.to); break; } }
    const half = b === null ? null : points.findIndex((p, i) => i >= a && sum[i] - sum[a] >= (sum[b] - sum[a]) / 2); if (!hole && b !== null && metresBetween(at(points[half]), run.middle) < 50) { out.push((points[b].time - points[a].time) / 1000); k = b + 1; } else { k = a + 1; while (k < points.length && metresBetween(at(points[k]), run.from) < NEAR) k++; }
  }
  return out;
}
const timesOf = (run) => phone.rides.flatMap((ride) => passes(run, ride).map((seconds) => ({ seconds, ride }))).sort((a, b) => a.ride.started - b.ride.started);
export const ridden = (ride) => mine().map((run) => [run, passes(run, ride)]).filter(([, all]) => all.length);

// The same way again, as a route: the start, some points in between, and the end. The planner fills in the streets.
function again(ride) {
  const { points } = data.asFixed(ride), sum = long(points), all = sum.at(-1), many = Math.max(1, Math.min(12, Math.round(all / 350))), spot = (p) => { const [x, z] = toMap(...at(p)); return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }; }, name = nameOf(ride.id);
  const vias = Array.from({ length: many }, (_, k) => points[sum.findIndex((d) => d >= (all * (k + 1)) / (many + 1))]).map((p) => ({ ...spot(p), name: "your own way", via: true })), stops = [{ ...spot(points[0]), name: "the start of " + (name ?? "your route") }, ...vias, { ...spot(points.at(-1)), name: "the end of " + (name ?? "your route") }];
  journey.book.change("a new trip", () => ({ stops, when: { kind: "now" }, by: "ride", bike: null })); ui.openTrip();
}
// A file that every map app can read. Without the ends, like everything about rides that you share.
function file(ride) {
  const safe = sharing.rideToShare(ride); if (!safe) return ui.say("This route is too short to share. Nothing is left without its beginning and end."); const words = (s) => String(s).replace(/[<>&"]/g, " "), name = words(nameOf(ride.id) ?? "Route"), moved = safe.edit.moved ?? {};
  const text = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="skatemap" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>' + name + "</name><trkseg>" + safe.points.map((p, n) => { const [lng, lat] = moved[n] ?? [p.lng, p.lat]; return '<trkpt lat="' + lat.toFixed(6) + '" lon="' + lng.toFixed(6) + '"/>'; }).join("") + "</trkseg></trk></gpx>\n";
  return sharing.give([new File([text], name.trim().replace(/[^\w-]+/g, "-").toLowerCase() + ".gpx", { type: "application/gpx+xml" })]).catch((error) => ui.say("Sharing did not work: " + error.message));
}

export function setup(given) {
  ui = given; const { h, PAGES } = ui;
  PAGES.run = ({ id }) => {
    const run = runs.find((one) => one.id === id); if (!run) return [h("p", {}, "This run is not here any more.")]; W.lines("ring", [run.line.map((p) => toMap(...p))], "#ff1f6b", 5); const all = timesOf(run), best = Math.min(...all.map((one) => one.seconds)), [x, z] = toMap(...run.from);
    const name = h("input", { class: "text", value: run.name, maxlength: 50, "aria-label": "The name of this run", onchange: () => { run.name = name.value.trim() || run.name; keepRuns(); } });
    return [name, h("p", { class: "soft" }, distance(run.metres) + ". Every journey that goes over it is timed by itself."), all.length ? h("div", {}, [...all].reverse().map((one) => h("button", { class: "item", onclick: () => ui.open({ kind: "ride", id: one.ride.id }) }, h("b", {}, clock(one.seconds)), h("em", {}, one.seconds === best && all.length > 1 ? "your fastest" : ""), h("small", {}, dayOf(one.ride.started) + ", " + ui.rideOn(data.asFixed(one.ride)))))) : h("p", {}, "No journey went all the way over it yet."),
      h("div", { class: "row" }, h("button", { class: "main", onclick: () => ui.takeMe({ x, z, name: "the start of " + run.name }) }, "Take me to the start"), h("button", { class: "quiet", onclick: () => { const at1 = runs.indexOf(run); runs.splice(at1, 1); keepRuns(); ui.goBack(); ui.say("Taken away.", ["Undo", () => { runs.splice(at1, 0, run); keepRuns(); ui.render(); }]); } }, "Remove")), h("p", { class: "soft" }, "GPS can be some metres off, so a few seconds more or less say little. Only you see these times.")];
  };
}
const dropButton = (ride, text) => ui.h("button", { class: "quiet", onclick: () => { really = ride.id; ui.render(); } }, text);
const dropAsk = (ride) => { const { h } = ui; return h("div", { class: "why" }, h("b", {}, "Delete it for good? The line and what your phone felt are gone then."), h("div", { class: "row" }, h("button", { class: "main bad", onclick: () => { really = null; ui.dropRide(ride); } }, "Yes, delete it"), h("button", { class: "quiet", onclick: () => { really = null; ui.render(); } }, "Keep it"))); };
// The first thing after Finish. A thank you, and nothing that you have to do. The rest is behind Tell more, on the page that is also in Your journeys.
export function finished(ride, page) {
  const { h } = ui;
  return [h("h1", {}, "Thanks, enjoy your day."), howItWas.part(ride.id, ui), really === ride.id ? dropAsk(ride) : [h("button", { class: "main", onclick: () => ui.open(null) }, "Done"), h("div", { class: "row" }, h("button", { class: "quiet", onclick: () => { page.fresh = false; ui.render(); } }, "Tell more"), dropButton(ride, "Don’t keep"))],
    h("p", { class: "soft" }, "Kept on this device, in Your journeys. Only you see it.")];
}
// The file for testing the step counter.
function saveIt(ride) {
  const { h } = ui; return h("section", {}, h("h2", {}, "For testing"), h("div", { class: "chips" }, h("button", { class: "chip", onclick: () => recording.save(ride).then(({ name, samples }) => ui.say("Saved in your downloads: " + name + "." + (samples ? "" : " Your phone gave no motion with this one, so only the line is in it."))).catch((error) => ui.say("Saving did not work: " + error.message)) }, "Save this recording")),
    h("p", { class: "soft" }, "A file with everything your phone felt, to test the step counter with. It shows exactly where you went, also where you began and ended. It is never part of Share."));
}
// On the page of a journey.
export function part(ride, page) {
  const { h } = ui, kind = page.as ?? kindOf(ride.id), points = data.asFixed(ride).points, chip = (id, name) => h("button", { class: "chip", "aria-pressed": String(kind === id), onclick: () => { page.as = id; if (id !== "run") { if (id === "ride") delete as[ride.id]; else as[ride.id] = { ...as[ride.id], as: id }; keepAs(); } ui.render(); } }, name), out = [];
  out.push(howItWas.part(ride.id, ui));
  for (const [run, times] of ridden(ride)) out.push(h("button", { class: "item", onclick: () => ui.open({ kind: "run", id: run.id }) }, h("b", {}, run.name), h("em", {}, clock(Math.min(...times))), h("small", {}, "Your run, " + distance(run.metres))));
  const what = h("section", {}, h("h2", {}, "What was it?"), h("div", { class: "chips" }, chip("ride", "Just a journey"), chip("route", "A route"), chip("run", "A run"))); out.push(what);
  if (kind === "route") { const name = h("input", { class: "text", value: nameOf(ride.id) ?? "", maxlength: 50, placeholder: "Give it a name", "aria-label": "The name of this route", onchange: () => { as[ride.id] = { as: "route", name: name.value.trim() }; keepAs(); } }); what.append(h("div", { class: "asks" }, name, h("div", { class: "row" }, h("button", { class: "main", onclick: () => again(ride) }, "Do it again"), h("button", { class: "quiet", onclick: () => file(ride) }, "Share the route")), h("p", { class: "soft" }, "Sharing makes a file for any map app, without the first and last " + sharing.HIDDEN + " m and without the time."))); }
  if (kind === "run" && points.length > 5) {
    const sum = long(points), all = sum.at(-1), from = page.from ?? 0, to = page.to ?? 100, k = Math.max(0, sum.findIndex((d) => d >= (all * from) / 100)), last = sum.findIndex((d) => d >= (all * to) / 100 - 0.01), end = last < 0 ? points.length - 1 : last, some = points.slice(k, end + 1), metres = sum[end] - sum[k]; if (some.length > 1) setTimeout(() => W.lines("ring", [some.map((p) => toMap(...at(p)))], "#ff1f6b", 5), 0);
    const slide = (label, key, value) => ui.slide(label, value, 0, 100, 1, (v) => distance((all * v) / 100), (v) => { page[key] = +v; if ((page.to ?? 100) - (page.from ?? 0) < 2) page[key] = key === "from" ? Math.max(0, (page.to ?? 100) - 2) : Math.min(100, (page.from ?? 0) + 2); ui.render(); }), name = h("input", { class: "text", value: page.run ?? "", maxlength: 50, placeholder: "Give it a name", "aria-label": "The name of this run", oninput: () => { page.run = name.value; } });
    what.append(h("div", { class: "asks" }, h("p", { class: "soft" }, "Choose the stretch that you want to do again. It is pink on the map."), slide("From", "from", from), slide("Until", "to", to), name, h("button", { class: "main", disabled: metres < 100 || some.length < 5, onclick: () => { const line = some.map(at), xs = line.map((p) => p[0]), ys = line.map((p) => p[1]), half = sum[k] + metres / 2, run = { id: crypto.randomUUID(), city: CITY, name: page.run?.trim() || "Run of " + distance(metres), from: line[0], to: line.at(-1), middle: at(points[sum.findIndex((d) => d >= half)]), line, metres, box: [Math.min(...xs) - 0.0005, Math.min(...ys) - 0.0005, Math.max(...xs) + 0.0005, Math.max(...ys) + 0.0005], made: new Date().toISOString().slice(0, 10) }; runs.push(run); keepRuns(); delete page.as; ui.open({ kind: "run", id: run.id }); } }, metres < 100 ? "Choose at least 100 m" : "Save this run of " + distance(metres))));
  }
  out.push({ last: [saveIt(ride), really === ride.id ? dropAsk(ride) : h("div", {}, dropButton(ride, "Delete this journey"))] }); return out;
}
export const title = (ride) => nameOf(ride.id), length = rideMetres;

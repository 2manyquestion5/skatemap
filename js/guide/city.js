// The city: all data, the map and its layers. Nothing here knows about buttons or screens.

import { Network, metresBetween } from "../network.js";
import { estimate, matchRides } from "../roughness.js";
import { trafficOn, BUSY } from "../routes.js";
import { loadPack } from "../pack.js";
import { isHole } from "../ride.js";
import { FIRST_GEAR, GEAR_KINDS } from "../gear.js";
import * as store from "../store.js";
import { loadLooks, sights } from "../look.js";
import { Streets } from "./streets.js";
import { HillPlanner } from "./finder.js";
import { addPaving, showPaving } from "./paving.js";

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");

const AREA = "groningen";                      // the only place that names a city: the folder in packs/
const say = (text) => { document.getElementById("panel").textContent = text; };
// Everything about the city comes from one build, so the numbers of streets always fit each other.
const NEEDED = ["slopes", "spots", "town", "covers", "stairs", "parks", "hang", "above"].map((name) => name + ".json");
const [pack] = await Promise.all([loadPack(AREA, (part) => say("Loading the city, " + Math.round(part * 100) + "%"), NEEDED), store.ready()])
  .catch((error) => { say("The app could not start: " + error.message); throw error; });
const [slopes, spots, town, covers, stairs, parks, hang, sizes] = NEEDED.map((name) => pack.also[name]);
export const info = pack.info, megabytes = pack.megabytes + Object.entries(pack.info.later).filter(([name]) => !NEEDED.includes(name)).reduce((sum, [, size]) => sum + size, 0) / 1e6;
export { slopes, spots, town, covers, stairs, parks, hang, metresBetween, trafficOn, BUSY };
const sourceOf = (id) => info.sources.find((one) => one.id === id);
export const creditOf = (id) => { const one = sourceOf(id); return one ? one.owner + ", " + one.licence : ""; };
export const cityCredit = info.sources.find((one) => one.id.endsWith("_city"))?.owner ?? "the city";

// The middle of the city is where the places are, not the middle of its border.
const half = (list) => list.sort((a, b) => a - b)[list.length >> 1];
export const centre = town.places.length ? [0, 1].map((axis) => half(town.places.map((one) => one.at[axis]))) : info.middle;

// Photos from above, all in one file so that nobody can see which place you look at.
const aboveUrls = new Map();
export function fromAbove(n) {
  const image = document.createElement("img"); image.className = "pic"; image.alt = "From above";
  if (aboveUrls.has(n)) image.src = aboveUrls.get(n);
  else pack.later("above.bin").then((all) => {
    if (!aboveUrls.has(n)) { const start = sizes.slice(0, n).reduce((sum, size) => sum + size, 0); aboveUrls.set(n, URL.createObjectURL(all.slice(start, start + sizes[n], "image/jpeg"))); }
    image.src = aboveUrls.get(n);
  }).catch(() => { image.alt = "This photo is not on your phone yet"; });
  return image;
}
// Two more wishes than the app has: past skate spots, and streets you never rode.
class GuidePlanner extends HillPlanner {
  weigh(i, forward, plan, strength) {
    const best = super.weigh(i, forward, plan, strength), { near, fresh } = plan.prefs;
    if (!best || plan.plain) return best;
    if (near) best.factor *= Math.exp(-near.much * near.at[i] * strength);
    if (fresh && felt.has(i)) best.factor *= Math.exp((fresh / 10) * 1.5 * strength);
    return best;
  }
}
export const network = new Network(pack.network, pack.info), planner = new GuidePlanner(network, slopes);

// ---------------------------------------------------------------- your rides and what they say

export const gears = store.read("gears", []).filter((one) => GEAR_KINDS[one?.kind]).map((one) => { const { mode, label, ...specs } = GEAR_KINDS[one.kind]; return { ...specs, ...one }; });
if (!gears.length) gears.push(...structuredClone(FIRST_GEAR));
// What you marked is kept as a place, because a new map can number its streets differently.
export const marks = await store.all("choices"), choices = new Map(), corrections = new Map();
const streetOf = (mark) => network.nearest([mark.lng, mark.lat], 20)?.street;
function applyMarks() {
  choices.clear(); corrections.clear();
  for (const mark of marks) { const street = streetOf(mark); if (street === undefined) continue; if (mark.choice) choices.set(street, mark.choice); if (mark.paving) corrections.set(street, mark.paving); }
}
export async function markStreet(street, change) {
  const line = network.line(street), [a, b] = [line[(line.length - 1) >> 1], line[line.length >> 1]], old = marks.find((mark) => streetOf(mark) === street);
  const mark = { id: old?.id ?? crypto.randomUUID(), lng: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2, choice: old?.choice ?? null, paving: old?.paving ?? null, ...change };
  if (mark.choice || mark.paving) await store.save("choices", mark); else if (old) await store.remove("choices", old.id);
  if (old) marks.splice(marks.indexOf(old), 1);
  if (mark.choice || mark.paving) marks.push(mark);
  applyMarks(); if ("paving" in change) learn();
}

// rides: only real ones. beats: all of them behind each other, as one timeline in seconds, with holes and pauses made short.
export const rides = (await store.all("rides")).filter((ride) => ride.points?.length > 1).sort((a, b) => a.started - b.started);
export const before = {}, after = {}, felt = new Map(), beats = [], feltAt = new Map();
export let whole = 0;
// Works out again what your rides say. Everybody keeps the same objects, so nobody has to ask for them again.
export function learn() {
  Object.assign(before, estimate(network, [], gears, corrections)); Object.assign(after, estimate(network, rides, gears, corrections));
  felt.clear(); for (const [street, passes] of matchRides(network, rides, gears)) felt.set(street, passes);
  beats.length = 0; feltAt.clear(); let clock = 0;
  rides.forEach((ride, n) => ride.points.forEach((point, k) => {
    const last = ride.points[k - 1], hole = !last || isHole(last, point);
    clock += !last ? (n ? 6 : 0) : Math.min(hole ? 3 : 12, (point.time - last.time) / 1000);
    let street = -1;
    if (last && !hole && point.shake != null) street = network.nearest([(last.lng + point.lng) / 2, (last.lat + point.lat) / 2], 15)?.street ?? -1;
    beats.push({ t: clock, at: [point.lng, point.lat], shake: hole ? null : point.shake, hole, ride: n, street: felt.has(street) ? street : -1 });
  }));
  whole = clock;
  for (const beat of beats) if (beat.street >= 0 && !feltAt.has(beat.street)) feltAt.set(beat.street, beat.t);
  for (const street of felt.keys()) if (!feltAt.has(street)) feltAt.set(street, whole);
  streets?.refresh(before, after, feltAt);
}
export let streets = null;
applyMarks(); learn();
loadLooks(AREA, network).catch(console.warn);
// A photo of a street that somebody made, if there is one.
export function photoAt(at) {
  const near = network.nearest(at, 60); if (!near) return null;
  const one = sights({ network, street: near.street, point: at, paving: null, spots: [], satellite: false })[0];
  return one ? { element: one.show(), says: one.says } : null;
}

const protocol = new pmtiles.Protocol(), sources = {};
maplibregl.addProtocol("pmtiles", protocol.tile);
for (const f of pack.baseMap) { protocol.add(new pmtiles.PMTiles(new pmtiles.FileSource(f))); sources[f.name.split(".")[0]] = { type: "vector", url: "pmtiles://" + f.name }; }
// The large files come after the start: the map asks for a piece, and waits until the file is here.
export const waits = (name) => { protocol.add(new pmtiles.PMTiles({ getKey: () => name, getBytes: async (from, size) => ({ data: await (await pack.later(name)).slice(from, from + size).arrayBuffer() }) })); return { type: "vector", url: "pmtiles://" + name }; };
sources.names = { type: "geojson", tolerance: 1, attribution: pack.info.sources.map((s) => "© " + s.owner).join(", "), data: { type: "FeatureCollection",
  features: Array.from({ length: network.count }, (_, i) => i).filter((i) => network.name(i)).map((i) => ({ type: "Feature", properties: { name: network.name(i) }, geometry: { type: "LineString", coordinates: network.line(i) } })) } };
const base = (id, type, paint) => (sources[id] ? [{ id, type, source: id, "source-layer": "shapes", paint }] : []);
export const map = new maplibregl.Map({ container: "map", center: store.read("place", centre), zoom: 15.4, minZoom: 11, maxZoom: 19, maxPitch: 65, attributionControl: false,
  style: { version: 8, glyphs: new URL("vendor/fonts/", document.baseURI).href + "{fontstack}/{range}.pbf", sources, layers: [
    { id: "ground", type: "background", paint: { "background-color": "#1c1f27" } },
    ...base("green", "fill", { "fill-color": "#24382f" }), ...base("water", "fill", { "fill-color": "#20465c" }), ...base("buildings", "fill", { "fill-color": "#292e39" }),
    ...base("railways", "line", { "line-color": "#3b414b", "line-width": 1.2, "line-dasharray": [4, 2] }), ...base("motorways", "line", { "line-color": "#363c46", "line-width": 4 }),
    { id: "names", type: "symbol", source: "names", minzoom: 14.6, layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Liberation Sans Regular"], "text-size": 13, "symbol-spacing": 340 },
      paint: { "text-color": "#dfe3ea", "text-halo-color": "#1c1f27", "text-halo-width": 2 } }] } });
map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
await new Promise((ready) => map.once("load", ready));

streets = new Streets(network, before, after, feltAt, (i) => { const t = trafficOn(network, i); return t >= BUSY ? 3 : t >= 0.3 ? 2 : t > 0 ? 1 : 0; });
streets.ride = 1e8;
map.addSource("strips", waits("strips.pmtiles")); addPaving(map, "names"); map.addLayer(streets, "names");
export function bearing([a, b], [c, d]) { return (Math.atan2((c - a) * Math.cos((b * Math.PI) / 180), d - b) * 180) / Math.PI; }
export const marker = (html, cls, options = {}) => { const el = document.createElement("div"); el.className = cls; el.innerHTML = html; return new maplibregl.Marker({ element: el, ...options }); };
export const drawn = (id, features) => map.getSource(id).setData({ type: "FeatureCollection", features });
export const point = (coordinates, properties = {}) => ({ type: "Feature", properties, geometry: { type: "Point", coordinates } });
export const lineOf = (coordinates, properties = {}) => ({ type: "Feature", properties, geometry: { type: "LineString", coordinates } });

const spotOn = (i, part) => {
  const line = network.line(i), sizes = line.slice(1).map((p, k) => metresBetween(line[k], p));
  let left = part * sizes.reduce((x, y) => x + y, 0), k = 0; while (k < sizes.length - 1 && left > sizes[k]) left -= sizes[k++];
  const s = Math.min(1, left / (sizes[k] || 1)), [a, b] = [line[k], line[k + 1]];
  return { at: [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], turn: bearing(a, b) };
};
export const riseOf = (i) => { const one = slopes[i]; return one ? (Math.max(...one.z) - Math.min(...one.z)) / 100 : 0; };
{
  const sign = (draw) => { const canvas = document.createElement("canvas"); canvas.width = canvas.height = 48; const pen = canvas.getContext("2d"); pen.lineCap = pen.lineJoin = "round"; for (const [colour, width] of [["#14171b", 13], ["#fff8e8", 6]]) { pen.strokeStyle = colour; pen.lineWidth = width; pen.beginPath(); draw(pen); pen.stroke(); } return pen.getImageData(0, 0, 48, 48); };
  map.addImage("down", sign((pen) => { pen.moveTo(12, 23); pen.lineTo(24, 11); pen.lineTo(36, 23); pen.moveTo(12, 37); pen.lineTo(24, 25); pen.lineTo(36, 37); }), { pixelRatio: 2 });
  map.addImage("drop", sign((pen) => { pen.moveTo(8, 14); pen.lineTo(24, 14); pen.lineTo(24, 34); pen.lineTo(40, 34); }), { pixelRatio: 2 });
  const steep = [], drops = [], dot = point;
  for (const [key, one] of Object.entries(slopes)) {
    const i = +key, size = Math.abs(one.g);
    if (size >= 3 && !one.r && network.length[i] >= 12) { const { at, turn } = spotOn(i, one.a); steep.push(dot(at, { size, turn: one.g > 0 ? turn + 180 : turn, text: Math.round(size) + "%" })); }
    if (one.d && !one.r) drops.push(dot(spotOn(i, one.w).at, { text: Math.abs(one.d) + " cm?" }));
  }
  const words = { "text-font": ["Liberation Sans Regular"], "text-size": 13, "text-optional": true, "text-anchor": "top" }, ink = { "text-color": "#fff8e8", "text-halo-color": "#14171b", "text-halo-width": 2 };
  for (const [id, features] of [["steep", steep], ["drops", drops]]) map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
  map.addLayer({ id: "steep", type: "symbol", source: "steep", minzoom: 13.5, filter: [">=", ["get", "size"], ["step", ["zoom"], 5, 15, 4, 16.3, 3]], paint: ink, layout: { ...words, "icon-image": "down", "icon-rotate": ["get", "turn"], "icon-rotation-alignment": "map", "icon-size": ["interpolate", ["linear"], ["get", "size"], 3, 0.5, 12, 1], "icon-padding": 14, "symbol-sort-key": ["-", ["get", "size"]], "text-field": ["step", ["zoom"], "", 16.2, ["get", "text"]], "text-offset": [0, 1.3] } });
  map.addLayer({ id: "drops", type: "symbol", source: "drops", minzoom: 16.4, paint: ink, layout: { ...words, "icon-image": "drop", "icon-size": 0.7, "text-field": ["get", "text"], "text-offset": [0, 1.1] } });
}


map.addSource("spot", { type: "geojson", lineMetrics: true, data: { type: "FeatureCollection", features: [] } });
map.addSource("others", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
map.addSource("covers", { type: "geojson", data: { type: "FeatureCollection", features: covers.map((one) => ({ type: "Feature", properties: { ring: one.ring ? 1 : 0 }, geometry: one.ring ? { type: "Polygon", coordinates: [one.line] } : { type: "LineString", coordinates: one.line } })) } });
map.addSource("spots", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
const round = { "line-cap": "round", "line-join": "round" };
map.addLayer({ id: "cover-roofs", type: "fill", source: "covers", filter: ["==", ["get", "ring"], 1], paint: { "fill-color": "#9db8ff", "fill-opacity": 0.85 } }, "names");
map.addLayer({ id: "cover-lines", type: "line", source: "covers", layout: round, paint: { "line-color": "#9db8ff", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 3, 18, 11] } }, "names");
map.addLayer({ id: "habitats", type: "heatmap", source: "spots", paint: { "heatmap-weight": ["get", "w"], "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 12, 0.9, 17, 2.2], "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], 12, 24, 17, 300], "heatmap-opacity": 0.75,
  "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "#19b57400", 0.25, "#19b57466", 0.6, "#7fe08a", 1, "#f4ffb0"] } }, "names");
map.addLayer({ id: "others", type: "line", source: "others", layout: round, paint: { "line-color": ["get", "colour"], "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 17, 7], "line-opacity": 0.9 } }, "all-streets");
map.addLayer({ id: "spot-case", type: "line", source: "spot", layout: round, paint: { "line-color": "#1c1f27", "line-width": 13 } }, "names");
map.addLayer({ id: "spot-line", type: "line", source: "spot", layout: round, paint: { "line-width": 7, "line-gradient": ["interpolate", ["linear"], ["line-progress"], 0, "#ffe08a", 1, "#ffb02e"] } }, "names");
map.addSource("shops", { type: "geojson", data: town.buildings });
map.addSource("places", { type: "geojson", data: { type: "FeatureCollection", features: town.places.map((one, n) => point(one.at, { n, k: one.k, name: one.name ?? one.t.replaceAll("_", " ") })) } });
map.addLayer({ id: "shops", type: "fill", source: "shops", minzoom: 14.5, paint: { "fill-color": ["match", ["get", "eat"], 1, "#5b4150", "#38415a"], "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14.5, 0, 15.3, 1] } }, "paving");
map.addLayer({ id: "places", type: "symbol", source: "places", minzoom: 16.6, filter: ["!", ["in", ["get", "name"], ["literal", ["toilets", "drinking water"]]]], layout: { "text-field": ["get", "name"], "text-font": ["Liberation Sans Regular"], "text-size": 12, "text-max-width": 7, "symbol-sort-key": ["match", ["get", "k"], "eat", 0, "other", 1, 2] }, paint: { "text-color": ["match", ["get", "k"], "eat", "#ffb08a", "other", "#9fd8ff", "#c3cbe6"], "text-halo-color": "#1c1f27", "text-halo-width": 1.6 } });
// What you are looking for now, lit up: lines of the spots, food, shops or parks.
map.addSource("marks", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
map.addSource("hits", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
const KIND = ["match", ["get", "kind"], "hill", "#ff8a5c", "smooth", "#7fd6c2", "park", "#cda6ff", "cover", "#9db8ff", "stairs", "#ff9ed2", "own", "#ffffff", "#ffc52e"];
map.addLayer({ id: "marks-area", type: "fill", source: "marks", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#4fc47f", "fill-opacity": 0.6 } }, "names");
map.addLayer({ id: "marks-case", type: "line", source: "marks", filter: ["!=", ["geometry-type"], "Polygon"], layout: round, paint: { "line-color": "#1c1f27", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 5, 18, 14] } }, "names");
map.addLayer({ id: "marks", type: "line", source: "marks", filter: ["!=", ["geometry-type"], "Polygon"], layout: round, paint: { "line-color": KIND, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 3, 18, 8] } }, "names");
map.addLayer({ id: "spots", type: "circle", source: "spots", paint: { "circle-color": KIND,
  "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, ["+", 2, ["*", 3, ["get", "p"]]], 17, ["+", 4, ["*", 6, ["get", "p"]]]], "circle-stroke-color": "#1c1f27", "circle-stroke-width": 2 } });
map.addLayer({ id: "hits", type: "circle", source: "hits", paint: { "circle-color": ["get", "colour"], "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3.5, 17, 9], "circle-stroke-color": "#1c1f27", "circle-stroke-width": 2 } });
// Signs: a coloured round with a small drawing, for toilets, water, tables and so on.
export const SIGNS = { toilet: ["#a9cdff", "WC"], water: ["#5fd0ff", "M12 4C8 10 6 12 6 15a6 6 0 0 0 12 0c0-3-2-5-6-11z"], table: ["#e8c07a", "M4 8h16M7 8l-2 10M17 8l2 10M3 13h18"], seat: ["#ffc52e", "M4 13h16M6 13v5M18 13v5M5 8h14"], hangplace: ["#7fe08a", "M3 12l9-7l9 7M6 11v8h12v-8"], hangout: ["#7fe08a", "M3 12l9-7l9 7M6 11v8h12v-8"], game: ["#ff9ed2", "M9 4a5.5 5.5 0 1 0 .01 0M13 13l6 6M19 5h.01"], book: ["#cda6ff", "M12 6v13M12 6C9 4 6 4 4 5v13c2-1 5-1 8 1c3-2 6-2 8-1V5c-2-1-5-1-8 1"], inside: ["#cda6ff", "M4 19V9l8-5l8 5v10zM10 19v-6h4v6"], flag: ["#ff5a3c", "M7 20V4h11l-3 4l3 4H7"], works: ["#ffb02e", "M12 4l8 15H4zM12 10v4M12 16.6h.01"], event: ["#cda6ff", "M5 7h14v12H5zM5 11h14M9 4v4M15 4v4"], bin: ["#a9bdb1", "M6 8h12l-1.5 12h-9zM4.5 8h15M10 5h4"], repair: ["#ffb08a", "M5 19l8-8M12 5a4.5 4.5 0 1 0 7 6l-3 0l-2-2v-3z"] };
for (const [id, [colour, d]] of Object.entries(SIGNS)) {
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d"); canvas.width = canvas.height = 56; pen.scale(2, 2); pen.beginPath(); pen.arc(14, 14, 12.5, 0, 7); pen.fillStyle = colour; pen.fill(); pen.lineWidth = 2; pen.strokeStyle = pen.fillStyle = "#1c1f27"; pen.stroke();
  if (d === "WC") { pen.font = "700 11px Rubik, sans-serif"; pen.textAlign = "center"; pen.fillText(d, 14, 18); } else { pen.translate(5, 5); pen.scale(0.75, 0.75); pen.lineWidth = 2.6; pen.lineCap = pen.lineJoin = "round"; pen.stroke(new Path2D(d)); }
  map.addImage("sign-" + id, pen.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
}
map.addSource("signs", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
const signLook = (low) => ({ "icon-image": ["concat", "sign-", ["get", "sign"]], "icon-size": ["interpolate", ["linear"], ["zoom"], 12, low, 17, 1.15], "icon-allow-overlap": true });
map.addLayer({ id: "signs", type: "symbol", source: "signs", minzoom: 14, filter: ["!", ["has", "hit"]], layout: signLook(0.45) });
map.addLayer({ id: "sign-hits", type: "symbol", source: "signs", filter: ["has", "hit"], layout: { ...signLook(0.6), "symbol-sort-key": ["get", "hit"] } });
map.addLayer({ id: "hit-names", type: "symbol", source: "hits", minzoom: 14.8, layout: { "text-field": ["get", "name"], "text-font": ["Liberation Sans Regular"], "text-size": 13, "text-offset": [0, 1], "text-anchor": "top", "text-max-width": 8 }, paint: { "text-color": "#fff8e8", "text-halo-color": "#1c1f27", "text-halo-width": 2 } });

// Roadworks and events, and on top of everything what you reported yourself.
for (const id of ["works", "reports"]) map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
map.addLayer({ id: "works-closed", type: "line", source: "works", filter: ["==", ["geometry-type"], "LineString"], minzoom: 13.5, layout: { "line-join": "round" }, paint: { "line-color": "#ffb02e", "line-width": ["interpolate", ["linear"], ["zoom"], 13.5, 2, 18, 7], "line-dasharray": [1.4, 1], "line-opacity": ["get", "on"] } }, "names");
map.addLayer({ id: "works", type: "symbol", source: "works", filter: ["==", ["geometry-type"], "Point"], minzoom: 13.5, layout: signLook(0.4), paint: { "icon-opacity": ["get", "on"] } });
map.addLayer({ id: "reports", type: "symbol", source: "reports", layout: { "icon-image": "sign-flag", "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 17, 1.1], "icon-allow-overlap": true } });

// ---------------------------------------------------------------- what you can switch on and off, the same everywhere

export const shows = { needs: true, paving: true, slopes: false, tall: false, town: true, spots: true, rides: true, habitats: false, rain: false, works: true, reports: true, trees: innerWidth > 820, lights: false, small: false };
const seen = (ids, on) => ids.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none"));
map.setLight({ anchor: "map", position: [1.4, 215, 40], color: "#ffffff", intensity: 0.3 });
export function show(what, on) {
  shows[what] = on;
  if (what === "paving") showPaving(map, null, on ? 0.9 : 0.25);
  if (what === "slopes") seen(["steep", "drops"], on);
  if (what === "town") seen(["shops", "places"], on);
  if (what === "needs") seen(["signs"], on);
  if (what === "works") seen(["works", "works-closed"], on);
  if (what === "reports") seen(["reports"], on);
  if (what === "spots") seen(["spots"], on);
  if (what === "habitats") { seen(["habitats"], on); for (const [key, v] of [["circle-opacity", on ? 0.45 : 1], ["circle-stroke-opacity", on ? 0.3 : 1]]) map.setPaintProperty("spots", key, ["case", ["==", ["get", "on"], 1], v, 0.13]); }
  if (what === "rain") seen(["cover-roofs", "cover-lines"], on);
  if (what === "rides") { streets.ride = on ? 1e8 : -1; map.triggerRepaint(); }
  if (what === "tall") {
    streets.hidden = on;
    if (on && !map.getLayer("tall")) {
      map.addSource("tall", waits("tall.pmtiles"));
      map.addLayer({ id: "tall", type: "fill-extrusion", source: "tall", "source-layer": "shapes", minzoom: 13.5, paint: { "fill-extrusion-color": ["interpolate", ["linear"], ["get", "h"], 2, "#353d54", 8, "#475172", 16, "#666c98", 35, "#a583a8", 65, "#ff9f86"], "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 14.5, ["get", "h"]], "fill-extrusion-opacity": 0.94 } }, "all-streets");
    }
    seen(["tall"], on); map.easeTo({ pitch: on ? 55 : 0, bearing: on ? map.getBearing() || -18 : 0, duration: calm ? 0 : 1000 });
  }
}
for (const [what, on] of Object.entries(shows)) if (what !== "tall") show(what, on);

// The rest of the city, quietly after the start, so that everything works without internet.
export const offline = { ready: false };
export async function fetchRest() {
  if (navigator.connection?.saveData) return;
  for (const name of Object.keys(info.later)) if (!NEEDED.includes(name)) await pack.later(name);
  offline.ready = true;
}

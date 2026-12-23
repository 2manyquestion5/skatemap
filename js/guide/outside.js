// Trees, street lights, bins and drains. Flat from above; trees stand up when the buildings do.

import { map, info, shows, waits, metresBetween } from "./city.js";

const FILE = "outside.pmtiles", EDGE = 8, FEW = 500, MANY = 1500, FROM = 15.8;      // corners of a tree, trees in 3D on a phone and elsewhere, zoom
export const here = FILE in info.later;
const GREEN = ["#4b8a5c", "#2f6b52", "#5f9a55"], TRUNK = "#6b4a34";                 // round, needles, narrow
const wide = (h, f) => (f === 1 ? h * 0.2 : f === 2 ? h * 0.12 : Math.min(6, h * 0.32));
const only = (kind) => ["==", ["get", "k"], kind];
// Sizes in metres on the map: twice as many pixels with every zoom step.
const metres = (value) => { const at = (zoom) => (2 ** zoom * 512) / (40075016.686 * Math.cos((map.getCenter().lat * Math.PI) / 180)); return ["interpolate", ["exponential", 2], ["zoom"], 14, ["*", value, at(14)], 20, ["*", value, at(20)]]; };

function add() {
  map.addSource("outside", waits(FILE));
  map.addSource("standing", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  const flat = { type: "circle", source: "outside", "source-layer": "shapes" }, crown = ["match", ["get", "f"], 1, ["*", 0.2, ["get", "h"]], 2, ["*", 0.12, ["get", "h"]], ["min", 6, ["*", 0.32, ["get", "h"]]]];
  map.addLayer({ id: "drains", ...flat, minzoom: 16.8, filter: only("drain"), paint: { "circle-color": "#0f1216", "circle-radius": metres(0.28), "circle-stroke-color": "#8b94a3", "circle-stroke-width": 1, "circle-pitch-alignment": "map" } }, "all-streets");
  map.addLayer({ id: "trees", ...flat, minzoom: 14.6, filter: only("tree"), paint: { "circle-color": ["match", ["get", "f"], 1, GREEN[1], 2, GREEN[2], GREEN[0]], "circle-radius": metres(crown), "circle-opacity": 0.62, "circle-pitch-alignment": "map" } }, "all-streets");
  map.addLayer({ id: "glow", ...flat, minzoom: 14, filter: only("light"), paint: { "circle-color": "#ffd98a", "circle-radius": metres(9), "circle-blur": 1, "circle-opacity": 0.5, "circle-pitch-alignment": "map" } }, "names");
  map.addLayer({ id: "lights", ...flat, minzoom: 15.5, filter: only("light"), paint: { "circle-color": "#fff3cf", "circle-radius": 2 } }, "names");
  map.addLayer({ id: "bins", type: "symbol", source: "outside", "source-layer": "shapes", minzoom: 16.2, filter: only("bin"), layout: { "icon-image": "sign-bin", "icon-size": ["interpolate", ["linear"], ["zoom"], 16.2, 0.4, 18, 0.75] } });
  map.addLayer({ id: "standing", type: "fill-extrusion", source: "standing", minzoom: FROM, paint: { "fill-extrusion-color": ["get", "c"], "fill-extrusion-base": ["get", "low"], "fill-extrusion-height": ["get", "high"], "fill-extrusion-opacity": 0.95 } }, "all-streets");
  map.on("moveend", soon); map.on("sourcedata", (event) => { if (event.sourceId === "outside" && event.isSourceLoaded) soon(); });
}
let waiting = 0;
const soon = () => { clearTimeout(waiting); waiting = setTimeout(stand, 120); };

// One part of a tree: a ring around its middle, from one height to another.
function ring([lon, lat], r, low, high, c) {
  const up = r / 111320, right = up / Math.cos((lat * Math.PI) / 180), points = Array.from({ length: EDGE + 1 }, (_, k) => { const turn = ((k % EDGE) / EDGE) * 2 * Math.PI; return [lon + Math.cos(turn) * right, lat + Math.sin(turn) * up]; });
  return { type: "Feature", properties: { low, high, c }, geometry: { type: "Polygon", coordinates: [points] } };
}
function tree({ h, f }, at) {
  const r = wide(h, f), c = GREEN[f] ?? GREEN[0], light = ["#5da06f", "#3b7d61", "#72ae66"][f] ?? "#5da06f";
  if (f === 1) return [ring(at, 0.25, 0, h * 0.15, TRUNK), ring(at, r, h * 0.15, h * 0.45, c), ring(at, r * 0.68, h * 0.45, h * 0.72, c), ring(at, r * 0.34, h * 0.72, h, light)];
  return [ring(at, Math.max(0.2, h * 0.02), 0, h * 0.32, TRUNK), ring(at, r, h * 0.3, h * 0.74, c), ring(at, r * 0.65, h * 0.74, h, light)];
}
// Only the trees you can see are made, and only when you look closely.
let last = "";
function stand() {
  const on = shows.trees && shows.tall && map.getZoom() >= FROM; let features = [];
  if (on) {
    const view = map.getBounds(), middle = map.getCenter().toArray(), found = new Map();
    for (const one of map.querySourceFeatures("outside", { sourceLayer: "shapes", filter: only("tree") })) { const at = one.geometry.coordinates; if (view.contains(at)) found.set(at.map((v) => v.toFixed(5)).join(), [at, one.properties]); }
    let list = [...found.values()]; const most = innerWidth <= 820 ? FEW : MANY;
    if (list.length > most) list = list.map((one) => [metresBetween(one[0], middle), one]).sort((a, b) => a[0] - b[0]).slice(0, most).map(([, one]) => one);
    features = list.flatMap(([at, about]) => tree(about, at));
    const key = list.length + "/" + (list[0]?.[0] ?? "") + "/" + (list.at(-1)?.[0] ?? ""); if (key === last) return; last = key;
  } else { if (!last) return; last = ""; }
  map.getSource("standing").setData({ type: "FeatureCollection", features });
}
const LAYERS = { trees: ["trees", "standing"], lights: ["glow", "lights"], small: ["bins", "drains"] };
export function showOutside(what) {
  if (!here) return;
  if (!map.getSource("outside")) { if (!shows[what] || what === "tall") return; add(); for (const one of Object.keys(LAYERS)) visible(one); }
  if (what !== "tall") visible(what);
  map.setPaintProperty("trees", "circle-opacity", shows.tall ? 0.28 : 0.62);       // under a standing tree this is its shadow
  soon();
}
const visible = (what) => LAYERS[what].forEach((id) => map.setLayoutProperty(id, "visibility", shows[what] ? "visible" : "none"));

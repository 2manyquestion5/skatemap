// The map: our own base map from the area pack, the streets on top, and the ways to colour them.

import { INK } from "./drawings.js";
import { GROUNDS, STATES, groundOf } from "./roughness.js";
import { BUSY, trafficOn } from "./routes.js";

const GREY = "#a5a5a0";
const FIVE = ["#1757ac", "#6aabf1", "#a5a5a0", "#f18a59", "#b3261e"];   // good to bad, grey in the middle

// Every way to colour the streets: what each step means, and which step a street gets.
export const VIEWS = {
  none: { label: "Just the map", steps: [] },
  comfort: { label: "How well it suits you", steps: [["The fifth that suits you best", FIVE[0]], ["Better than most", FIVE[1]], ["In the middle", FIVE[2]], ["Worse than most", FIVE[3]], ["The worst fifth, or never", FIVE[4]]] },
  rough: { label: "Roughness", steps: [["Very smooth", FIVE[0]], ["Smooth", FIVE[1]], ["Medium", FIVE[2]], ["Rough", FIVE[3]], ["Very rough", FIVE[4]]] },
  surface: { label: "Surface", steps: [["Asphalt, concrete", "#257de0"], ["Bricks, tiles, stones", "#d4633f"], ["Loose or unpaved", "#e0a92e"], ["Unknown", GREY]] },
  cars: { label: "Car traffic", steps: [["No cars", "#74adef"], ["Calm", "#3a86dd"], ["Some", "#1a59aa"], ["Busy", "#0b2c5c"]] },
  space: { label: "Bike and walking space", steps: [["Bike path or lane", "#257de0"], ["Footpath, or a street with a sidewalk", "#f47230"], ["Neither, or unknown", GREY]] },
  light: { label: "Light at night", steps: [["Lit", "#257de0"], ["Not lit", INK], ["Unknown", GREY]] },
  sure: { label: "How we know the roughness", steps: [["Measured by you", "#0e3d7e"], ["Reported by a mapper", "#2f7bd3"], ["Predicted", "#74adef"], ["Unknown", GREY]] },
};

const five = (value, edges) => edges.filter((edge) => value >= edge).length;

function steps(network, roughness, i, comfort) {
  const paving = roughness.paving(i), traffic = trafficOn(network, i), kind = network.kind(i);
  const lane = network.fact("bike_lane", i), sidewalk = network.fact("sidewalk", i), lit = network.fact("lit", i);
  return {
    comfort,
    rough: five(roughness.value[i], [2, 3.5, 5, 7]),
    surface: GROUNDS.indexOf(groundOf(paving)),
    cars: traffic === 0 ? 0 : traffic <= 0.35 ? 1 : traffic < BUSY ? 2 : 3,
    space: kind === "cycleway" || (lane && lane !== "none") ? 0
      : traffic === 0 || sidewalk === "one" || sidewalk === "both" ? 1 : 2,
    light: lit === "yes" ? 0 : lit === "no" ? 1 : 2,
    sure: STATES.length - 1 - roughness.state[i],
  };
}

// All streets as map shapes, each with its step for every view.
export function streetShapes(network, roughness, planner, plan) {
  const NEVER = 1e6;
  const factors = Float64Array.from({ length: network.count }, (_, i) => {
    const ways = [true, false].map((forward) => planner.weigh(i, forward, plan, 1)).filter(Boolean);
    return Math.min(NEVER, ...ways.map((way) => (way.why ? NEVER : way.factor)));
  });
  // Compared with the other streets here: "suits you" only means something next to the alternatives.
  const sorted = factors.filter((factor) => factor < NEVER).sort();
  const edges = [0.2, 0.4, 0.6, 0.8].map((part) => sorted[Math.floor(part * sorted.length)] ?? NEVER);
  const features = [];
  for (let i = 0; i < network.count; i++) {
    const traffic = trafficOn(network, i);
    features.push({
      type: "Feature", geometry: { type: "LineString", coordinates: network.line(i) },
      properties: { i, name: network.name(i) ?? "", size: traffic >= BUSY ? 3 : traffic >= 0.3 ? 2 : traffic > 0 ? 1 : 0,
        ...steps(network, roughness, i, factors[i] === NEVER ? 4 : five(factors[i], edges)) },
    });
  }
  return { type: "FeatureCollection", features };
}

export const collection = (features = []) => ({ type: "FeatureCollection", features });
export const lineShape = (line, properties = {}) => ({ type: "Feature", properties, geometry: { type: "LineString", coordinates: line } });
export const pointShape = (point, properties = {}) => ({ type: "Feature", properties, geometry: { type: "Point", coordinates: point } });

// ---- the aerial photo: the only thing that comes from another address, and only when you switch it on

export const aerialTile = (z, x, y) => "https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/" + [z, x, y].join("/") + ".jpeg";

export function showAerial(map, on) {
  if (on && !map.getSource("aerial")) {
    map.addSource("aerial", { type: "raster", tiles: [aerialTile("{z}", "{x}", "{y}")], tileSize: 256, maxzoom: 21, attribution: "Aerial photo: Beeldmateriaal Nederland, PDOK, CC BY 4.0" });
    map.addLayer({ id: "aerial", type: "raster", source: "aerial" }, "streets-edge");
  } else if (!on && map.getSource("aerial")) {       // gone, so that nothing is asked any more
    map.removeLayer("aerial");
    map.removeSource("aerial");
  }
  map.setPaintProperty("streets-edge", "line-opacity", on ? 0 : 1);
  map.setPaintProperty("rides", "line-color", on ? "#ffffff" : INK);
  map.setPaintProperty("rides-missed", "line-color", on ? "#ffffff" : INK);
  drawnOver = on;
  colourBy(map, coloured);
}
let drawnOver = false, coloured = "none";

const byZoom = (...stops) => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops];
const bySize = (a, b, c, d) => ["match", ["get", "size"], 3, a, 2, b, 1, c, d];

export function makeMap(pack) {
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);
  const sources = {}, tiles = (name) => name + ".pmtiles";
  for (const file of pack.baseMap) {
    protocol.add(new pmtiles.PMTiles(new pmtiles.FileSource(file)));
    sources[file.name] = { type: "vector", url: "pmtiles://" + file.name };
  }
  const empty = () => ({ type: "geojson", data: collection() });
  for (const id of ["streets", "others", "yours", "rides", "chosen", "skate", "spots", "ends"]) sources[id] = empty();
  sources.streets = { ...empty(), tolerance: 0.5,
    attribution: pack.info.sources.map((source) => "© " + source.owner).join(", ") };
  const { settlements } = pack.places;
  // Open on the largest town, not on the middle of the area, which can be a field.
  const main = settlements.rank.indexOf(Math.min(...settlements.rank));
  const middle = main < 0 ? pack.info.middle : [settlements.lon[main] / 1e6, settlements.lat[main] / 1e6];
  sources.towns = { type: "geojson", data: collection(settlements.name.map((name, i) =>
    pointShape([settlements.lon[i] / 1e6, settlements.lat[i] / 1e6], { name, rank: settlements.rank[i] }))) };

  const base = (id, type, paint) => (sources[tiles(id)] ? [{ id, type, source: tiles(id), "source-layer": "shapes", paint }] : []);
  const round = { "line-cap": "round", "line-join": "round" };
  const font = ["Liberation Sans Regular"];
  const map = new maplibregl.Map({
    container: "map", center: middle, zoom: 14, minZoom: 9, maxZoom: 20,
    attributionControl: { compact: true },
    style: { version: 8, glyphs: new URL("vendor/fonts/", document.baseURI).href + "{fontstack}/{range}.pbf", sources, layers: [
      { id: "ground", type: "background", paint: { "background-color": "#eef0ee" } },
      ...base("green", "fill", { "fill-color": "#c3e6b4" }),
      ...base("water", "fill", { "fill-color": "#8fd0f2" }),
      ...base("buildings", "fill", { "fill-color": "#dde0e2" }),
      ...base("railways", "line", { "line-color": "#b9b6af", "line-width": 1.2, "line-dasharray": [4, 2] }),
      ...base("motorways", "line", { "line-color": "#cfc8b8", "line-width": byZoom(9, 1, 14, 5, 18, 16) }),
      { id: "streets-edge", type: "line", source: "streets", minzoom: 13, layout: round,
        paint: { "line-color": "#c4cacd", "line-width": byZoom(13, bySize(3.4, 2.6, 1.6, 1.2), 18, bySize(18, 14, 9, 6)) } },
      { id: "streets", type: "line", source: "streets", layout: round,
        paint: { "line-color": "#ffffff", "line-width": byZoom(10, bySize(1.2, 0.5, 0.2, 0.2), 13, bySize(2.4, 1.6, 0.9, 0.8), 18, bySize(16, 12, 7, 4.5)) } },
      { id: "rides", type: "line", source: "rides", filter: ["!", ["has", "missed"]], layout: { ...round, visibility: "none" }, paint: { "line-color": INK, "line-width": 3, "line-opacity": 0.7 } },
      { id: "rides-missed", type: "line", source: "rides", filter: ["has", "missed"], layout: { visibility: "none" }, paint: { "line-color": INK, "line-width": 2, "line-opacity": 0.7, "line-dasharray": [1.5, 2.5] } },
      { id: "chosen", type: "line", source: "chosen", layout: round, paint: { "line-color": "#f2a600", "line-width": 11, "line-opacity": 0.55 } },
      { id: "others", type: "line", source: "others", layout: round, paint: { "line-color": INK, "line-width": 4, "line-opacity": 0.45 } },
      { id: "yours-edge", type: "line", source: "yours", layout: round, paint: { "line-color": INK, "line-width": 11 } },
      { id: "yours", type: "line", source: "yours", layout: round, paint: { "line-color": "#e23f22", "line-width": 7 } },
      { id: "street-names", type: "symbol", source: "streets", minzoom: 14.5, filter: ["!=", ["get", "name"], ""],
        layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": font, "text-size": 12, "symbol-spacing": 320 },
        paint: { "text-color": "#55534d", "text-halo-color": "#ffffff", "text-halo-width": 1.5 } },
      { id: "towns", type: "symbol", source: "towns", maxzoom: 16, filter: ["<=", ["get", "rank"], ["step", ["zoom"], 2, 11, 4, 13, 5]],
        layout: { "text-field": ["get", "name"], "text-font": font, "text-size": ["match", ["get", "rank"], 1, 18, 2, 16, 3, 14, 12], "symbol-sort-key": ["get", "rank"] },
        paint: { "text-color": "#3c3b37", "text-halo-color": "#ffffff", "text-halo-width": 2 } },
      { id: "skate", type: "symbol", source: "skate", minzoom: 11, layout: { "icon-image": "ramp", "icon-allow-overlap": true, "icon-size": byZoom(11, 0.55, 14, 0.9, 17, 1.2) } },
      { id: "spots", type: "circle", source: "spots", paint: { "circle-radius": 7, "circle-color": "#f2a600", "circle-stroke-color": INK, "circle-stroke-width": 2 } },
      { id: "ends", type: "circle", source: "ends", paint: { "circle-radius": 8, "circle-color": "#ffffff", "circle-stroke-color": INK, "circle-stroke-width": 5 } },
    ] },
  });
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
  map.on("load", () => map.addImage("ramp", rampSign(), { pixelRatio: 2 }));
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  return map;
}

// A quarter pipe on a dark disc: here you can skate.
function rampSign() {
  const size = 60, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const pen = canvas.getContext("2d");
  pen.beginPath(); pen.arc(30, 30, 27, 0, 2 * Math.PI);
  pen.fillStyle = INK; pen.fill();
  pen.lineWidth = 4; pen.strokeStyle = "#ffffff"; pen.stroke();
  pen.beginPath(); pen.moveTo(16, 17); pen.quadraticCurveTo(19, 38, 44, 40); pen.lineTo(16, 40); pen.closePath();
  pen.fillStyle = "#ffffff"; pen.fill();
  return pen.getImageData(0, 0, size, size);
}

export function colourBy(map, view) {
  const { steps: known } = VIEWS[view];
  coloured = view;
  map.setPaintProperty("streets", "line-opacity", drawnOver && !known.length ? 0 : 1);
  map.setPaintProperty("streets", "line-color", known.length
    ? ["match", ["get", view], ...known.slice(0, -1).flatMap(([, colour], step) => [step, colour]), known.at(-1)[1]] : "#ffffff");
}

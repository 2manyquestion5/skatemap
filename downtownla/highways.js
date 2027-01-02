// The highways: only to tap and to know about. They are not among the streets, so no route goes there and nobody is asked if they are good to skate.
// The list is pack/highways.json (make/highways.py says what is in it), with lines(), at() and whatIs() for other parts that want to know that some asphalt is a highway.
import * as W from "./world.js";
import * as bridges from "./bridges.js";
import * as whole from "./whole.js";
import { network } from "./app/js/guide/city.js";

const CELL = 60, MAY_BRIDGE = 8, HALF = { trunk: 7, primary: 6.5, secondary: 6, tertiary: 4.5, cycleway: 1.6, footway: 1, path: 1, steps: 1, service: 2 };
export let pieces = [], roads = []; const cells = new Map(), ways = new Map();
export async function load() {
  try {
    const got = await fetch(W.ROOT + "pack/highways.json"); if (!got.ok) return; const made = await got.json(); roads = made.highways;
    pieces = made.pieces.map((one, n) => { let lng = 0, lat = 0; const line = []; for (let k = 0; k < one.g.length; k += 2) line.push(W.toMap((lng += one.g[k]) / 1e6, (lat += one.g[k + 1]) / 1e6)); return { ...one, n, name: made.names[one.n] ?? null, line }; });
    for (const one of pieces) { ways.set(one.o, one); for (let k = 1; k < one.line.length; k++) { const [a, b] = [one.line[k - 1], one.line[k]], step = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 30)); for (let s = 0; s <= step; s++) { const key = Math.floor((a[0] + (b[0] - a[0]) * s / step) / CELL) + "_" + Math.floor((a[1] + (b[1] - a[1]) * s / step) / CELL); if (!cells.has(key)) cells.set(key, new Set()); cells.get(key).add(one); } } }
  } catch (error) { console.warn(error.message); }
}
export const byWay = (way) => ways.get(way) ?? null;
const away = (line, x, z) => { let least = Infinity; for (let k = 1; k < line.length; k++) { const [ax, az] = line[k - 1], dx = line[k][0] - ax, dz = line[k][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return least; };
// The highway at a spot, or null. deck: you see the top of a bridge there. What is on that bridge counts then, and else what lies below it, for the highway and for the street.
export function at(x, z, deck, slack = 0) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), near = new Set(), covered = bridges.decksAt(x, z).some((one) => !one.rail), level = (up) => (deck ? up : !up || !covered); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const one of cells.get((cx + i) + "_" + (cz + j)) ?? []) near.add(one);
  let best = null, gap = slack; for (const one of near) { if (one.down || !level(!!one.up)) continue; const off = away(one.line, x, z) - one.wide / 2; if (off < gap) { gap = off; best = one; } } if (!best) return null;
  const street = network.nearest(W.toEarth(x, z), 30, (i) => !/^motorway/.test(network.kind(i)) && level(!!(network.may[i] & MAY_BRIDGE)));
  return street && street.metres - (HALF[network.kind(street.street)] ?? 3.2) < Math.max(gap, -best.wide / 2 + 1) ? null : best;
}
// How a piece is called: by its number and its name, never a guess. A ramp is called after what it leads to.
export function whatIs(one) {
  const mine = one.h.map((k) => roads[k]).filter(Boolean), called = (road) => road.ref ?? road.name; if (one.ramp) return { title: mine.length ? "Ramp of " + mine.map(called).join(" and ") : "Ramp of a highway", number: null };
  const name = one.name ?? mine[0]?.name ?? null, refs = mine.map((road) => road.ref).filter(Boolean); return { title: name ?? (refs.join(" and ") || "Highway"), number: refs.length && name ? refs.join(" and ") : null };
}
// All of it, as far as this map goes.
export const lines = (one) => { const key = one.h[0]; return (key === undefined || one.ramp ? [one] : pieces.filter((each) => !each.ramp && each.h.includes(key))).map((each) => each.line).filter((line) => line.some((p) => W.inside(...p))); };
export function setup({ h, PAGES, hoodLine, from }) {
  PAGES.highway = ({ n, x, z }) => { const one = pieces[n]; if (!one) return [h("p", {}, "Still loading.")]; const { title, number } = whatIs(one); whole.light({ key: "h" + (one.ramp ? "r" + n : one.h[0] ?? n), lines: lines(one) });
    return [h("div", {}, h("h1", {}, title), h("p", { class: "soft" }, [number, one.ramp ? "On or off a highway" : "Highway"].filter(Boolean).join(", "))), h("p", {}, one.bikes ? "Routes never go here, although the map says that bikes may." : "Cars only, routes never go here."), hoodLine(x, z), from("osm")]; };
}

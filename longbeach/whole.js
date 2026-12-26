// One thing as a whole: all of a street, a park, a lake or a canal. What belongs to it, what is in it, and the light around it on the map.
import * as W from "./world.js";
import { eye, clamp } from "./engine.js";
import { network, planner, parks, after, corrections } from "./app/js/guide/city.js";
import * as bridges from "./bridges.js";

const { toMap, toEarth } = W, lineOf = (i) => network.line(i).map((p) => toMap(...p)), size = Math.hypot;
const within = (ring, x, z) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };
const awayFrom = (ring, x, z) => { let least = Infinity; for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) { const [a, b] = ring[j], dx = ring[k][0] - a, dz = ring[k][1] - b, t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1); least = Math.min(least, size(a + dx * t - x, b + dz * t - z)); } return least; };
const areaOf = (ring) => { let sum = 0; for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) sum += ring[j][0] * ring[k][1] - ring[k][0] * ring[j][1]; return Math.abs(sum) / 2; };

// ================================================================ streets

const named = new Map(); for (let i = 0; i < network.count; i++) { const name = network.name(i); if (name) { if (!named.has(name)) named.set(name, []); named.get(name).push(i); } }
const GAP = 45;       // metres: a street goes on across a junction or a square
const wholes = new Map();
// All pieces with the same name that hang together. Without a name only the piece itself.
export function streetOf(i) {
  if (wholes.has(i)) return wholes.get(i); const name = network.name(i); if (!name) return [i];
  const left = new Set(named.get(name)), out = [i], ends = (k) => [network.start[k], network.end[k]].map((n) => [n, ...toMap(network.lng[n], network.lat[n])]); left.delete(i);
  for (let q = 0; q < out.length; q++) { const mine = ends(out[q]); for (const k of [...left]) if (ends(k).some(([n, x, z]) => mine.some(([m, a, b]) => n === m || size(x - a, z - b) < GAP))) { left.delete(k); out.push(k); } }
  for (const k of out) wholes.set(k, out); return out;
}
// How long it is. The two halves of a wide road, or a bike path with the same name beside it, count once.
export function lengthOf(ids) {
  let sum = 0; const counted = [];
  for (const i of [...ids].sort((a, b) => network.length[b] - network.length[a])) {
    const line = lineOf(i), k = Math.max(1, line.length >> 1), [a, b] = [line[k - 1], line[k]], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, long = size(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long;
    const beside = counted.some((other) => { for (let q = 1; q < other.length; q++) { const [ax, az] = other[q - 1], dx = other[q][0] - ax, dz = other[q][1] - az, l = size(dx, dz); if (!l || Math.abs((dx * u + dz * v) / l) < 0.9) continue; const t = ((x - ax) * dx + (z - az) * dz) / (l * l); if (t > 0 && t < 1 && size(ax + dx * t - x, az + dz * t - z) < 30) return true; } return false; });
    if (!beside) { sum += network.length[i]; counted.push(line); }
  } return sum;
}
// What it is made of: [[paving or null, share], ...], the most first. Pieces nobody described count as null.
export function madeOf(ids) { const all = new Map(); let sum = 0; for (const i of ids) { if (network.kind(i) === "steps") continue; const what = corrections.get(i) ?? network.fact("paving", i), m = network.length[i]; all.set(what, (all.get(what) ?? 0) + m); sum += m; } return [...all].map(([what, m]) => [what, m / (sum || 1)]).sort((a, b) => b[1] - a[1]); }
// How it rolls, over the part where somebody knows, and which part that is.
export function rollsOf(ids) { let sum = 0, known = 0, all = 0; for (const i of ids) { const m = network.length[i]; all += m; if (after.state[i]) { known += m; sum += after.value[i] * m; } } return { value: known ? sum / known : null, known: all ? known / all : 0 }; }

// ================================================================ parks

const shapes = (g) => (!g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).map((shape) => shape.map((ring) => ring.map((p) => toMap(...p))));
const boxed = (one) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [ring] of one.shapes) for (const [x, z] of ring) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } one.box = [a, b, c, d]; return one; };
export const greens = parks.map((one, n) => ({ n, name: one.n ?? null, k: one.k, sport: one.sport, o: one.o, m2: one.m, shapes: shapes(one.g), spot: toMap(...one.at) })).filter((one) => one.shapes.length).map(boxed);
export const holds = (one, x, z) => x >= one.box[0] && x <= one.box[2] && z >= one.box[1] && z <= one.box[3] && one.shapes.some(([ring, ...holes]) => within(ring, x, z) && !holes.some((hole) => within(hole, x, z)));
export const parkAt = (x, z) => greens.filter((one) => one.k === "park" && one.name && holds(one, x, z)).sort((a, b) => a.m2 - b.m2)[0] ?? null;
export const parkFor = (one) => greens.find((g) => g.k === "park" && g.o === one.o) ?? null;
const pathsIn = new Map();
// How much path runs through it, in metres.
export function pathsOf(one) { if (!pathsIn.has(one.n)) { let sum = 0; const [a, b, c, d] = one.box; for (let i = 0; i < network.count; i++) { const line = network.line(i), [x, z] = toMap(...line[line.length >> 1]); if (x > a && x < c && z > b && z < d && holds(one, x, z)) sum += network.length[i]; } pathsIn.set(one.n, sum); } return pathsIn.get(one.n); }

// ================================================================ lakes, rivers and canals (pack/waters.json)

export let waters = [];
const opened = (flat) => { const out = []; let x = 0, z = 0; for (let k = 0; k < flat.length; k += 2) { x += flat[k]; z += flat[k + 1]; out.push([x / 2, z / 2]); } return out; };
export async function load() { try { const got = await fetch(W.ROOT + "pack/waters.json"); if (!got.ok) return; waters = (await got.json()).waters.map((one, n) => boxed({ n, water: true, name: one.n, k: one.k, m2: one.m2, metres: one.metres, sure: one.how === "area" || !one.n, cut: !!one.cut, spot: toMap(...one.at), shapes: one.g.map((shape) => shape.map((ring) => W.straight(opened(ring)))) })); } catch (error) { console.warn(error.message); } }
export const waterAt = (x, z) => waters.filter((one) => holds(one, x, z)).sort((a, b) => a.m2 - b.m2)[0] ?? null;
const crossed = new Map();
// The bridges over it: the middle of their deck lies in the water, or just beside where the water is cut away under them.
export function bridgesOver(one) { if (!crossed.has(one.n) && bridges.list.length) crossed.set(one.n, bridges.list.map((deck) => { const way = [...deck.ways].sort((a, b) => b.length - a.length)[0], k = Math.floor(way.length / 6) * 3; return { name: deck.name, rail: deck.rail, x: way[k], z: way[k + 2] }; }).filter(({ x, z }) => x > one.box[0] - 25 && x < one.box[2] + 25 && z > one.box[1] - 25 && z < one.box[3] + 25 && (holds(one, x, z) || one.shapes.some(([ring]) => awayFrom(ring, x, z) < 14)))); return crossed.get(one.n) ?? []; }

// ================================================================ a place where you can really go

// The closest spot on a street or path that the planner can reach. For water that is on the shore, for a park a path in it when there is one.
export function reachable(one, x, z, mode) {
  const snap = (a, b, far) => { const got = planner.snap(toEarth(a, b), mode); if (!got || got.metres > far) return null; const [u, v] = toMap(...got.point); return { x: u, z: v }; };
  if (!one.water) { const here = snap(x, z, 60); if (here && (holds(one, here.x, here.z) || one.shapes.some(([ring]) => awayFrom(ring, here.x, here.z) < 40))) return here; }
  const rim = one.shapes.flatMap(([ring]) => ring).map((p) => [size(p[0] - x, p[1] - z), p]).sort((a, b) => a[0] - b[0]), step = Math.max(1, Math.floor(rim.length / 160));
  for (let k = 0; k < rim.length; k += k < 40 ? 1 : step) { const got = snap(...rim[k][1], one.water ? 60 : 40); if (got && !(one.water && holds(one, got.x, got.z) && !bridges.decksAt(got.x, got.z).length)) return got; }
  return snap(...one.spot, 500);
}

// ================================================================ the light around it

let lit = null, wide = 0; const LIGHT = "#2a2cff";
let asked = false; export const begin = () => { asked = false; }, end = () => { if (!asked) light(null); };
export function light(next) { asked = !!next; if (next?.key === lit?.key) return; lit = next; draw(); }
export const litNow = () => lit?.key ?? null;
function draw() {
  wide = lit?.area ? clamp(eye.far / 230, 1.6, 30) : clamp(eye.far / 110, 3.2, 60); const lines = lit?.lines ?? null;
  W.lines("whole-edge", lines, "#ffffff", wide * 1.6, 1.1); W.lines("whole", lines, LIGHT, wide, 1.5); W.fill("whole-fill", lit?.area?.shapes ?? null, LIGHT, lit?.area?.water ?? false);
}
setInterval(() => { if (!lit) return; const now = lit.area ? clamp(eye.far / 230, 1.6, 30) : clamp(eye.far / 110, 3.2, 60); if (Math.abs(Math.log(now / wide)) > 0.25) draw(); }, 300);
export const lightStreet = (ids) => light({ key: "s" + ids.join(), lines: ids.map(lineOf) });
export const lightArea = (one) => light({ key: (one.water ? "w" : "p") + one.n, area: one, lines: one.shapes.flat().map((ring) => [...ring, ring[0]]) });
// Every point of a set of pieces or of the edge of an area, to show all of it at once.
export const pointsOf = (ids, one) => (one ? one.shapes.flatMap(([ring]) => ring) : ids.flatMap(lineOf));
// About how long the drawn water is: half of the way around it.
export const longOf = (one) => one.shapes.reduce((sum, [ring]) => sum + ring.reduce((way, p, k) => { const q = ring[(k + 1) % ring.length]; return way + size(p[0] - q[0], p[1] - q[1]); }, 0) / 2, 0);

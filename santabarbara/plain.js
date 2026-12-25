// The simple map: flat and calm. Streets, water, parks and buildings as shapes, and your trip. No shadows, no trees, no heights, so it asks much less of a phone.
// Water and green come from pack/plain.json, buildings from the squares close by, streets from the planner.
import { T, scene, uniforms, eye, redraw, onFrame, clamp, small, light } from "./engine.js";
import * as W from "./world.js";
import { network } from "./app/js/guide/city.js";
import * as bridges from "./bridges.js";

const look = { land: "#f4f2ec", beyond: "#dfe1dd", green: "#d5e5c3", beach: "#f0e4bf", water: "#a9d0e2", house: "#e1dcd1", street: "#ffffff", main: "#ffe2a3", path: "#cfc9bb", edge: "#cdc8bb", bike: "#a9b7dd" };
const all = new T.Group(); all.visible = false; scene.add(all); let ready = null;
// Painted one over the other in a fixed order, so nothing flickers however far away you are.
const flat = (colour, order) => { const one = new T.ShaderMaterial({ depthTest: false, depthWrite: false, side: T.DoubleSide, uniforms: { uNight: uniforms.uNight, uTone: { value: new T.Color(colour) } }, vertexShader: "attribute vec2 aSpot; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(aSpot.x, 0., aSpot.y, 1.); }", fragmentShader: "uniform vec3 uTone; uniform float uNight; void main() { gl_FragColor = vec4(uTone * mix(vec3(1.), vec3(.2, .23, .3), uNight), 1.);\n#include <colorspace_fragment>\n}" }); one.order = order; return one; };
function mesh(spots, order, material, place) { const shape = new T.BufferGeometry(); shape.setAttribute("aSpot", new T.BufferAttribute(spots, 2)); if (order) shape.setIndex(new T.BufferAttribute(order, 1)); else shape.setDrawRange(0, spots.length / 2); const one = new T.Mesh(shape, material); if (place) shape.boundingSphere = new T.Sphere(new T.Vector3(place[0], 0, place[1]), place[2]); else one.frustumCulled = false; one.layers.set(1); one.renderOrder = material.order; all.add(one); return one; }

const NAMES = { water: 2, green: 1, beach: 1 }, big = new Map();
function filled(rings) {      // all shapes of one kind, cut into triangles
  const spots = [], order = []; for (const shape of rings) { const lines = shape.map((flat1) => { const out = []; let x = 0, y = 0; for (let k = 0; k < flat1.length; k += 2) { x += flat1[k]; y += flat1[k + 1]; out.push(new T.Vector2(x / 2, y / 2)); } return out; }), first = spots.length / 2; for (const p of lines.flat()) spots.push(p.x, p.y); let cut = []; try { cut = T.ShapeUtils.triangulateShape(lines[0], lines.slice(1)); } catch { continue; } for (const three of cut) order.push(first + three[0], first + three[1], first + three[2]); } return [new Float32Array(spots), new Uint32Array(order)];
}

// Streets as bands. Their width is in metres, and never so thin that you lose them.
const CELL = 1500, WIDTH = { motorway: 13, trunk: 13, primary: 12, secondary: 10.5, tertiary: 9, unclassified: 6.5, residential: 6.5, living_street: 6, busway: 6, pedestrian: 6, service: 4, cycleway: 3.2, footway: 1.8, path: 1.8, steps: 1.8, track: 2.6 }, MAIN = /^(motorway|trunk|primary|secondary)/, THIN = /^(footway|path|steps|track|service)$/, few = { value: 3 };
const bands = (colour, order, more) => { const one = new T.ShaderMaterial({ depthTest: false, depthWrite: false, side: T.DoubleSide, uniforms: { uNight: uniforms.uNight, uTone: { value: new T.Color(colour) }, uFew: few, uMore: { value: more } }, vertexShader: "attribute vec2 aSpot; attribute vec3 aSide; uniform float uFew, uMore; void main() { float w = max(aSide.z * .1, uFew * (aSide.z > 80. ? 1.5 : aSide.z > 55. ? 1. : .5)) * .5 + uMore * min(uFew, 2.5); gl_Position = projectionMatrix * viewMatrix * vec4(aSpot.x + aSide.x / 127. * w, 0., aSpot.y + aSide.y / 127. * w, 1.); }", fragmentShader: "uniform vec3 uTone; uniform float uNight; void main() { gl_FragColor = vec4(uTone * mix(vec3(1.), vec3(.42, .46, .56), uNight), 1.);\n#include <colorspace_fragment>\n}" }); one.order = order; return one; };
const sorts = { edge: bands(look.edge, 4, 0.5), thin: bands(look.path, 5, 0), bike: bands(look.bike, 6, 0), street: bands(look.street, 7, 0), main: bands(look.main, 8, 0) }, cells = new Map();
function layStreets() {
  for (let i = 0; i < network.count; i++) { const kind = network.kind(i), line = network.line(i), [x, z] = W.toMap(...line[line.length >> 1]), key = Math.floor(x / CELL) + "_" + Math.floor(z / CELL); if (!cells.has(key)) cells.set(key, { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, thin: [], bike: [], street: [], main: [], made: null }); const to = MAIN.test(kind) ? "main" : kind === "cycleway" ? "bike" : THIN.test(kind) ? "thin" : "street"; cells.get(key)[to].push(i); }
}
function band(list, material, cell) {
  let count = 0; const lines = list.map((i) => { const line = network.line(i).map((p) => W.toMap(...p)); count += line.length; return [line, (WIDTH[network.kind(i).replace("_link", "")] ?? 5) * 10]; }), spots = new Float32Array(count * 4), side = new Int8Array(count * 8), order = []; let q = 0;
  for (const [line, wide] of lines) line.forEach(([x, z], k) => { const [a, b] = line[Math.max(0, k - 1)], [c, d] = line[Math.min(line.length - 1, k + 1)], size = Math.hypot(c - a, d - b) || 1, u = (-(d - b) / size) * 127, v = ((c - a) / size) * 127; spots.set([x, z, x, z], q * 4); side.set([u, v, Math.min(127, wide), 0, -u, -v, Math.min(127, wide), 0], q * 8); if (k) order.push(q * 2 - 2, q * 2 - 1, q * 2, q * 2, q * 2 - 1, q * 2 + 1); q++; });
  const one = mesh(spots, new Uint32Array(order), material, [cell.x, cell.z, CELL * 0.95]); one.geometry.setAttribute("aSide", new T.BufferAttribute(side, 4)); return one;
}
// Only the cells you can see are made, one at a time, so that the map keeps moving.
function laying() {
  let next = null, near = Infinity; for (const cell of cells.values()) { const d = Math.max(Math.abs(cell.x - eye.x), Math.abs(cell.z - eye.z)) - CELL / 2, thin = eye.far < 2300 && d < eye.far * 1.2 + 300; if (cell.fine) for (const one of cell.fine) one.visible = thin; if (cell.made) for (const one of cell.made) one.visible = d < eye.far * 2.2 + 800; if (d < near && (!cell.made && d < eye.far * 1.6 + 800 || !cell.fine && thin)) { near = d; next = cell; } }
  if (!next) return; if (!next.made) { const some = [...next.street, ...next.main]; next.made = some.length ? [band(some, sorts.edge, next), band(next.street, sorts.street, next), band(next.main, sorts.main, next)] : []; } else next.fine = [band(next.thin, sorts.thin, next), band(next.bike, sorts.bike, next)]; redraw();
}

// Buildings close by, from the same squares as the drawn map: so you can click every one of them.
const houses = flat(look.house, 3), standing = new Map();
function building() {
  if (eye.far > 1900) { for (const one of standing.values()) one.visible = false; return; } const want = W.squaresNear(small ? 520 : 800); for (const [name, one] of standing) if (!want.some((s) => s.name === name)) { all.remove(one); one.geometry.dispose(); standing.delete(name); W.forgetFlat(name); } else one.visible = true;
  for (const one of want) { if (standing.has(one.name) || one.asked) continue; one.asked = true; W.wakeFlat(one).then((spots) => { one.asked = false; if (!spots || !on || standing.has(one.name)) return; standing.set(one.name, mesh(spots, null, houses, [one.cx, one.cz, 480])); redraw(); }).catch((error) => { one.asked = false; one.lost = true; console.error(error); }); break; }
}

let on = false, clock = 0;
async function prepare() {
  const got = await fetch(W.ROOT + "pack/plain.json").then((r) => { if (!r.ok) throw new Error("no simple map"); return r.json(); }), ground = flat(look.land, 0), under = flat(look.beyond, -1); mesh(new Float32Array([-9e4, -9e4, 9e4, -9e4, 9e4, 9e4, -9e4, 9e4]), new Uint32Array([0, 1, 2, 0, 2, 3]), under);
  const spots = [], order = []; for (const [i, j] of W.index.squares) { const k = spots.length / 2, s = W.SIDE; spots.push(i * s, j * s, (i + 1) * s, j * s, (i + 1) * s, (j + 1) * s, i * s, (j + 1) * s); order.push(k, k + 1, k + 2, k, k + 2, k + 3); } mesh(new Float32Array(spots), new Uint32Array(order), ground);
  for (const name of ["green", "beach", "water"]) if (got[name]?.length) { const [a, b] = filled(got[name]); mesh(a, b, flat(look[name], NAMES[name])); } layStreets();
}
export const isOn = () => on;
export async function show(yes) {
  if (yes === on) return; if (yes) { ready ??= prepare().catch((error) => { ready = null; throw error; }); await ready; } on = yes; all.visible = yes; light(!yes); W.setPlain(yes); bridges.see(!yes); if (!yes) { for (const [name, one] of standing) { all.remove(one); one.geometry.dispose(); W.forgetFlat(name); } standing.clear(); } clearInterval(clock); if (yes) { clock = setInterval(() => { if (document.visibilityState === "visible") { laying(); building(); } }, 60); for (let n = 0; n < 6; n++) laying(); } redraw(4);
}
onFrame(() => { if (on) few.value = clamp(eye.far / innerHeight * 2.4, 0.4, 60); return false; });

// ---------------------------------------------------------------- names of streets, along the street

let pieces = null; function named() { if (pieces) return pieces; const groups = new Map(); for (let i = 0; i < network.count; i++) { const name = network.name(i); if (!name || /^(footway|path|steps)$/.test(network.kind(i))) continue; const line = network.line(i), mid = line.length >> 1, [x, z] = W.toMap(...line[mid]), key = name + "/" + Math.floor(x / 350) + "/" + Math.floor(z / 350), long = network.length[i], old = groups.get(key); if (!old || long > old.long) { const [a, b] = W.toMap(...line[Math.max(0, mid - 1)]); groups.set(key, { name, x: (x + a) / 2, z: (z + b) / 2, a: [a, b], b: [x, z], long, weight: MAIN.test(network.kind(i)) ? 3 : network.kind(i) === "tertiary" ? 2 : 1 }); } } return (pieces = [...groups.values()].sort((a, b) => b.weight - a.weight || b.long - a.long)); }
export function names(h, project, free) {
  if (!on || eye.far > 2600) return []; const out = [], reach = eye.far * 0.9, said = new Map(), least = eye.far > 1500 ? 3 : eye.far > 900 ? 2 : 1; let n = 0;
  for (const one of named()) { if (one.weight < least || Math.abs(one.x - eye.x) > reach || Math.abs(one.z - eye.z) > reach) continue; const s = project(one.x, 0, one.z), p = s && project(...[one.a[0], 0, one.a[1]]), q = s && project(...[one.b[0], 0, one.b[1]]); if (!s || !p || !q) continue; const before = said.get(one.name); if (before?.some(([x, y]) => Math.hypot(x - s[0], y - s[1]) < 420)) continue; let turn = Math.atan2(q[1] - p[1], q[0] - p[0]); if (turn > Math.PI / 2) turn -= Math.PI; if (turn < -Math.PI / 2) turn += Math.PI; const long = one.name.length * 6.4, w = Math.abs(Math.cos(turn)) * long + 14, t = Math.abs(Math.sin(turn)) * long + 14; if (!free(s[0] - w / 2, s[1] - t / 2, w, t)) continue; said.set(one.name, [...(before ?? []), s]);
    out.push(h("span", { class: "street", style: "transform:translate(" + s[0] + "px," + s[1] + "px) translate(-50%,-50%) rotate(" + turn.toFixed(3) + "rad)" }, one.name)); if (++n > (small ? 16 : 34)) break; }
  return out;
}

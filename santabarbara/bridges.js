// Bridges with a real deck. Where they are is from the map, how high they are from the laser scan or a guess; the railings, the pillars and
// the gates of the ones that open are drawn. The ground below stays as it is, so that you see the water, the path or the road under it.
import { T, camera, uniforms, small, redraw } from "./engine.js";
import { dress, waterMesh, floor, ground as earth, inPlain, setAbove, parts, ROOT, NL, index } from "./world.js";
import { setHeight } from "./movers.js";

const COLOURS = ["#c9c1ae", "#93b06c", "#4f8091", "#7b818a", "#b9b7ad", "#b0705a", "#a89e92", "#cfc7b6", "#938a80", "#d3bd90", "#ab9a8c", "#a0988a", "#a89c8b", "#8a7f77", "#e6d6ac", "#8b9098"], tone = (hex) => { const c = new T.Color(hex); return [c.r, c.g, c.b]; };
const SIDE = tone("#aaa598"), BELOW = tone("#6f6b63"), STEEL = tone("#5b6670"), WHITE = tone("#eceae4"), RED = tone("#c22a22"), CONCRETE = tone("#b9b7ad"), KINDS = COLOURS.map(tone), CELL = 24;
export let list = []; const cells = new Map(); let mesh = null, wet = null;

// ================================================================ how high it is

// Every deck above a place: its height there, and which way it goes.
export function decksAt(x, z) {
  const out = []; for (const [d, a, b, c] of cells.get(Math.floor(x / CELL) + "_" + Math.floor(z / CELL)) ?? []) { const p = list[d].p, [ax, ay, az, bx, by, bz, cx, cy, cz] = [p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]], whole = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (!whole) continue; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / whole, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / whole; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue; if (!out.some((one) => one.d === d)) out.push({ d, y: u * ay + v * by + (1 - u - v) * cy, rail: list[d].rail }); }
  return out;
}
// Which way a deck goes at a place, and how far that is from where it begins or ends.
const along = (d, x, z) => { let best = null, least = Infinity; for (const way of list[d].ways) { let gone = 0, mine = null, off = Infinity; for (let k = 3; k < way.length; k += 3) { const ax = way[k - 3], az = way[k - 1], dx = way[k] - ax, dz = way[k + 2] - az, l = dx * dx + dz * dz || 1, long = Math.sqrt(l), t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), o = Math.hypot(x - ax - dx * t, z - az - dz * t); if (o < off) { off = o; mine = [dx / long, dz / long, gone + long * t]; } gone += long; } if (mine && off < least) { least = off; best = [mine[0], mine[1], Math.min(mine[2], gone - mine[2])]; } } return best ?? [1, 0, 0]; };
// The pieces of street that the map calls a bridge, to know whether a line there goes over or under.
const over = new Map(); const NEAR = 30;
export function mapped(list) { for (const line of list) for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]]; for (let i = Math.floor(Math.min(a[0], b[0]) / NEAR); i <= Math.floor(Math.max(a[0], b[0]) / NEAR); i++) for (let j = Math.floor(Math.min(a[1], b[1]) / NEAR); j <= Math.floor(Math.max(a[1], b[1]) / NEAR); j++) { const key = i + "_" + j; if (!over.has(key)) over.set(key, []); over.get(key).push([a, b]); } } }
const onBridge = (x, z, u, v) => (over.get(Math.floor(x / NEAR) + "_" + Math.floor(z / NEAR)) ?? []).some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (!l || Math.abs(dx * u + dz * v) / l < 0.9) return false; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l / l)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 0.7; });
// The heights along a line. At every step it can lie on the ground or on a deck that is there; what the map says, and as few jumps as can be, decide.
export function levels(spots) {
  let some = false; const steps = spots.map(([x, z], k) => {
    const ground = earth(x, z), here = decksAt(x, z); if (!here.length) return [[ground, 0]]; some = true;
    const [a, b] = [spots[Math.max(0, k - 1)], spots[Math.min(spots.length - 1, k + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, yes = onBridge(x, z, u, v); let ramp = false;
    const decks = here.map((one) => { const [p, q, end] = along(one.d, x, z), same = Math.abs(p * u + q * v) > 0.75; if (same && end < 30 && one.y - ground < 7) ramp = true; return [Math.max(one.y, ground), same ? (yes || (end < 30 && one.y - ground < 7) ? 0 : 0.4) : yes ? 0.5 : 1.5]; });
    return [[ground, yes ? 8 : ramp ? 0.5 : 0], ...decks];
  });
  if (!some) return steps.map(([[y]]) => y);
  let cost = steps[0].map(([, c]) => c); const from = [null];
  for (let k = 1; k < steps.length; k++) { const free = Math.hypot(spots[k][0] - spots[k - 1][0], spots[k][1] - spots[k - 1][1]) * 0.3, back = [], next = steps[k].map(([y, c], n) => { let best = Infinity; for (let m = 0; m < cost.length; m++) { const all = cost[m] + Math.max(0, Math.abs(y - steps[k - 1][m][0]) - free); if (all < best) { best = all; back[n] = m; } } return best + c; }); from.push(back); cost = next; }
  const out = []; let n = cost.indexOf(Math.min(...cost)); for (let k = steps.length - 1; k >= 0; k--) { out[k] = steps[k][n][0]; n = from[k]?.[n]; } return out;
}
const ray = new T.Raycaster(), spot = new T.Vector2();
// The place on a deck under a point of the screen, or null.
export function deckHit(px, py) { if (!mesh?.visible) return null; spot.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2); ray.setFromCamera(spot, camera); ray.layers.enableAll(); const { origin: o, direction: d } = ray.ray, hit = ray.intersectObject(mesh, false)[0]; return hit && d.y < -0.01 && o ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null; }

// ================================================================ how it looks

const LOOK = { key: "bridge", head: "varying vec3 vTone, vAt; varying vec3 vRail;\n", normal: "normal", vertex: "attribute vec3 aTone, aRail; vec3 place() { vTone = aTone; vRail = aRail; vAt = position; return position; }\n",
  fragment: "float speck(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }\n",
  // A railing is one flat piece; only its posts and bars are left, and from far away only the top bar.
  leave: "if (vRail.z > .5) { float away = distance(vAt, uEye); bool bar = vRail.y > .9 || (away < 260. && (fract(vRail.x / 1.8) < .05 || (away < 130. && (abs(vRail.y - .55) < .035 || abs(vRail.y - .22) < .035)))); if (!bar) discard; }",
  colour: "float away = distance(vAt, uEye); vec3 c = vTone * (1. + (speck(vAt.xz * 14.) - .5) * .06 * (1. - smoothstep(60., 260., away))); diffuseColor.rgb = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * .8 + .12, uDim * .7);" };

function build(kept) {
  const at = [], normal = [], colour = [], rail = []; const push = (p, n, c, r = [0, 0, 0]) => { at.push(...p); normal.push(...n); colour.push(...c); rail.push(...r); };
  const flat = (p, order, lift, c, up) => { for (let k = 0; k < order.length; k += 3) { let [a, b, d] = [order[k] * 3, order[k + 1] * 3, order[k + 2] * 3]; const turn = (p[b] - p[a]) * (p[d + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[d] - p[a]); if (turn > 0 === up) [b, d] = [d, b]; for (const q of [a, b, d]) push([p[q], p[q + 1] + lift, p[q + 2]], [0, up ? 1 : -1, 0], c); } };
  const quad = (a, b, d, e, c, r) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, m = n.map((w) => w / l); [a, b, d, a, d, e].forEach((p, k) => push(p, m, c, r ? r[[0, 1, 2, 0, 2, 3][k]] : undefined)); };
  // A beam between two points, with four sides.
  const beam = (a, b, w, c, w2 = w) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, f = d.map((v) => v / l), s = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [-f[2], 0, f[0]], sl = Math.hypot(...s), u = s.map((v) => v / sl), v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]], put = (p, i, j, k) => p.map((q, n) => q + (u[n] * i + v[n] * j) * k), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const [i, j] = C[k], [m, n] = C[(k + 1) % 4]; quad(put(a, m, n, w / 2), put(a, i, j, w / 2), put(b, i, j, w2 / 2), put(b, m, n, w2 / 2), c); } };
  const post = (x, z, low, top, r, c, r2 = r, sides = 8) => { for (let k = 0; k < sides; k++) { const p = (k / sides) * 6.2832, q = ((k + 1) / sides) * 6.2832; quad([x + Math.cos(q) * r, low, z + Math.sin(q) * r], [x + Math.cos(p) * r, low, z + Math.sin(p) * r], [x + Math.cos(p) * r2, top, z + Math.sin(p) * r2], [x + Math.cos(q) * r2, top, z + Math.sin(q) * r2], c); } };
  for (const one of kept.decks) {
    flat(one.p, one.t, -Math.min(0.5, one.thick * 0.6), CONCRETE, true); flat(one.p, one.t, -one.thick, BELOW, false); for (const [kind, p, order] of one.strips) flat(p, order, 0, KINDS[kind] ?? CONCRETE, true);
    for (const [p, along1] of one.rings) { let far = 0; for (let k = 0; k < along1.length; k++) { const a = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], b = [p[k * 3 + 3], p[k * 3 + 4], p[k * 3 + 5]], l = Math.hypot(b[0] - a[0], b[2] - a[2]), low = (q, y) => [q[0], q[1] + y, q[2]]; quad(low(b, -one.thick), low(a, -one.thick), a, b, SIDE); if (along1[k] && !one.rail) { if (one.small || NL) quad(a, b, low(b, 1.05), low(a, 1.05), STEEL, [[far, 0, 1], [far + l, 0, 1], [far + l, 1, 1], [far, 1, 1]]); else quad(a, b, low(b, 0.85), low(a, 0.85), CONCRETE); } far += l; } }
  }
  for (const [x, top, z, low, r] of kept.pillars) post(x, z, low, top, r, SIDE);
  for (const one of kept.towers) {        // two towers with cables, as tall as in the laser scan. How the cables hang is drawn
    const [x, y, z] = one.at, [u, v] = one.way, put = (d, s, h) => [x + u * d + v * s, h, z + v * d - u * s], high = one.top - y; post(x, z, one.foot, y, 5.2, WHITE, 4.4); post(x, z, y, one.top, 4.4, WHITE, 1.9);
    for (const way of [-1, 1]) for (let k = 1; k <= 10; k++) for (const s of [one.left, one.right]) { const d = way * k * 14.5, p = put(d, -s, 0), deck = decksAt(p[0] - Math.sign(-s) * v * 1.5, p[2] + Math.sign(-s) * u * 1.5).sort((a, b) => b.y - a.y)[0]; beam([x, y + high * (0.5 + 0.045 * k), z], [p[0], deck?.y ?? y - Math.abs(d) * 0.03, p[2]], 0.34, WHITE); }
  }
  for (const one of kept.moving) {        // how it opens is known, how it looks is drawn
    const [x, y, z] = one.at, [u, v] = one.way, half = one.half + 0.35, reach = one.span / 2 + 0.8, put = (d, s, h) => [x + u * d + v * s, y + h, z + v * d - u * s];
    if (one.how === "OPH") { const tall = Math.min(8.5, 4.6 + one.span * 0.2); for (const s of [-half, half]) { beam(put(-reach, s, -0.6), put(-reach, s, tall), 0.5, WHITE); beam(put(-reach - reach * 0.9, s, tall + 0.35), put(reach * 0.75, s, tall + 0.35), 0.42, WHITE); beam(put(reach * 0.75, s, tall + 0.2), put(reach * 0.75, s, 0), 0.12, STEEL); } beam(put(-reach, -half, tall), put(-reach, half, tall), 0.45, WHITE); beam(put(-reach * 1.9, -half, tall + 0.35), put(-reach * 1.9, half, tall + 0.35), 1.1, STEEL); }
    if (one.how === "HEF") for (const d of [-reach, reach]) { for (const s of [-half, half]) beam(put(d, s, -0.6), put(d, s, 7.5), 0.8, WHITE); beam(put(d, -half, 7.3), put(d, half, 7.3), 0.5, WHITE); }
    if (one.how === "DR") post(x, z, earth(x, z) - 0.6, y - 0.4, Math.min(2.6, half), SIDE, undefined, 14);
    if (!one.rail) for (const [d, s] of [[-reach - 3, half], [reach + 3, -half]]) for (let k = 0; k < 6; k++) beam(put(d, s, 0.9 + k * 0.75), put(d, s, 1.65 + k * 0.75), 0.17, k % 2 ? WHITE : RED);
  }
  const shape = new T.BufferGeometry(); for (const [name, values] of [["position", at], ["normal", normal], ["aTone", colour], ["aRail", rail]]) shape.setAttribute(name, new T.Float32BufferAttribute(values, 3)); shape.computeBoundingSphere();
  mesh = dress(new T.Mesh(shape), { ...LOOK, uniforms: {} }, { side: T.DoubleSide }); mesh.castShadow = !small; mesh.receiveShadow = true; parts.over.add(mesh);
  const spots = []; for (const [p, order] of kept.wet) for (const n of order) spots.push(p[n * 3], p[n * 3 + 1], p[n * 3 + 2]); if (spots.length) { const pond = new T.BufferGeometry(); for (let k = 0; k < spots.length; k += 9) { const [ax, , az, bx, , bz, cx, , cz] = spots.slice(k, k + 9); if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0) for (let q = 0; q < 3; q++) [spots[k + 3 + q], spots[k + 6 + q]] = [spots[k + 6 + q], spots[k + 3 + q]]; } pond.setAttribute("position", new T.Float32BufferAttribute(spots, 3)); pond.setAttribute("normal", new T.Float32BufferAttribute(Float32Array.from(spots, (_, k) => (k % 3 === 1 ? 1 : 0)), 3)); pond.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array((spots.length / 3) * 2), 2)); wet = waterMesh(pond); parts.over.add(wet); }
}
// In the photo view the bridges are in the photo already.
// In the photo the decks are not drawn. You see their top there all the same, because it is in the picture.
export const flat = () => !mesh?.visible;
let seen = true; export const see = (yes) => { seen = yes; for (const one of [mesh, wet]) if (one) one.visible = yes; redraw(3); };
export async function load() {
  try {
    const got = await fetch(ROOT + "pack/bridges.json"); if (!got.ok) return; const kept = await got.json(), metres = (all) => { for (let k = 0; k < all.length; k++) all[k] /= 100; return all; };
    for (const one of kept.decks) { metres(one.p); one.thick /= 100; one.ways.forEach(metres); for (const [p] of one.rings) metres(p); for (const [, p] of one.strips) metres(p); } kept.wet.forEach(([p]) => metres(p)); kept.pillars.forEach(metres); for (const one of kept.towers) { metres(one.at); for (const key of ["top", "foot", "left", "right"]) one[key] /= 100; } for (const one of kept.moving) { metres(one.at); one.half /= 100; one.span /= 100; }
    list = kept.decks; list.forEach(({ p, t }, d) => { for (let k = 0; k < t.length; k += 3) { const tri = [t[k] * 3, t[k + 1] * 3, t[k + 2] * 3], xs = tri.map((n) => p[n]), zs = tri.map((n) => p[n + 2]); for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) { const key = i + "_" + j; if (!cells.has(key)) cells.set(key, []); cells.get(key).push([d, ...tri]); } } });
    build(kept); const top = (some) => (x, z) => { let y = null; for (const one of decksAt(x, z)) if (some(one)) y = Math.max(y ?? -Infinity, one.y); return y; }, any = top(() => true), rails = top((one) => one.rail); setAbove(any, levels); setHeight((x, z) => (inPlain() ? 0 : rails(x, z) ?? floor(x, z))); if (!seen) see(false); redraw(6);
  } catch (error) { console.error(error); }
}
// The bridge at a place on the map, for its page.
export const bridgeAt = (x, z) => { const one = decksAt(x, z).sort((a, b) => b.y - a.y)[0]; return one ? { ...list[one.d], y: one.y, room: one.y - earth(x, z) } : null; };

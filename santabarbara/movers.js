// Planes, trains and buses in the city, drawn. Where they are is real (planes) or worked out from the timetable and the last answer (trains, buses);
// how they look is made up.
import { T, scene, eye, onFrame, clamp, uniforms, camera } from "./engine.js";
import { floor, inside } from "./world.js";
import * as live from "./live.js";

const dummy = new T.Object3D(), tint = new T.Color(), all = [];
function fleet(shape, most, colour) { const one = new T.InstancedMesh(shape, new T.MeshLambertMaterial({ color: colour ?? "#fff" }), most); one.count = 0; one.frustumCulled = false; one.layers.set(1); one.castShadow = true; one.visible = false; scene.add(one); all.push(one); return one; }
const box = (w, h, d, x, y, z) => { const one = new T.BoxGeometry(w, h, d); one.translate(x, y + h / 2, z); return one; };

// ---------------------------------------------------------------- trains

const LOOK = { NS: [4, "#ffc917", "#1b2a7a"], ARR: [3, "#f2f4f6", "#d5202c"], AMTK: [6, "#c9ced4", "#1f4f8f"], METRO: [3, "#dfe3e6", "#0072bc"] }, LONG = 25.4, MOST = 160;
const body = fleet(box(24.6, 2.9, 2.9, 0, 0.8, 0), MOST), stripe = fleet(box(24.7, 0.45, 2.96, 0, 0.95, 0), MOST), glass = fleet(box(24.7, 0.95, 2.95, 0, 2.05, 0), MOST, "#1a2030"), under = fleet(box(20, 0.8, 2.2, 0, 0, 0), MOST, "#22252b");
for (const one of [body, stripe]) for (let k = 0; k < MOST; k++) one.setColorAt(k, tint.set("#fff"));
function drawTrains() {
  const list = live.runTrains(), big = clamp(eye.far / 420, 1, 5); let n = 0;
  for (const one of list) { const [cars, main, line] = LOOK[one.trip.by] ?? LOOK.ARR, [first, last] = [one.way[0][2], one.way.at(-1)[2]]; one.y = height(one.x, one.z) + 4 * big;
    for (let k = 0; k < cars && n < MOST; k++) { const back = one.d - (k + 0.5) * LONG * big, p = live.along(one.way, back < first ? Math.min(last, one.d + (k + 0.5) * LONG * big) : back); if (!p || !inside(p[0], p[1])) continue; dummy.position.set(p[0], height(p[0], p[1]) + 0.3, p[1]); dummy.rotation.set(0, p[2], 0); dummy.scale.setScalar(big); dummy.updateMatrix(); for (const part of [body, stripe, glass, under]) part.setMatrixAt(n, dummy.matrix); body.setColorAt(n, tint.set(one.down ? "#a9afb9" : main)); stripe.setColorAt(n, tint.set(one.down ? "#7d8592" : line)); n++; } }
  for (const part of [body, stripe, glass, under]) { part.count = n; part.visible = n > 0; part.instanceMatrix.needsUpdate = true; if (part.instanceColor) part.instanceColor.needsUpdate = true; } return n > 0;
}

// ---------------------------------------------------------------- buses, on the right side of the road, with the colour of their line. A grey one goes only by the timetable

const FLEET = 420, coach = fleet(box(11.9, 2.5, 2.5, 0, 0.45, 0), FLEET), band = fleet(box(12, 0.8, 2.56, 0, 0.6, 0), FLEET), panes = fleet(box(12, 1, 2.55, 0, 1.6, 0), FLEET, "#1a2030"), wheels = fleet(together([box(1, 0.9, 2.45, -3.6, 0, 0), box(1, 0.9, 2.45, 3.7, 0, 0)]), FLEET, "#15171c");
for (const one of [coach, band]) for (let k = 0; k < FLEET; k++) one.setColorAt(k, tint.set("#fff"));
const quiet = (one) => one.how === "table" || one.how === "loose";
function drawBuses() {
  const list = live.runBuses(), big = clamp(eye.far / 260, 1, 4.5); let n = 0;
  for (const one of list.slice(0, FLEET)) { const side = one.turn === null ? 0 : 1.7 * big, turn = one.turn ?? 0; one.y = height(one.x, one.z) + 3 * big; dummy.position.set(one.x + Math.sin(turn) * side, height(one.x, one.z) + 0.15, one.z + Math.cos(turn) * side); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(big); dummy.updateMatrix(); for (const part of [coach, band, panes, wheels]) part.setMatrixAt(n, dummy.matrix); coach.setColorAt(n, tint.set(quiet(one) ? "#a9afb9" : "#f4f5f7")); band.setColorAt(n, tint.set(quiet(one) ? "#7d8592" : one.colour ?? "#2a2cff")); n++; }
  for (const part of [coach, band, panes, wheels]) { part.count = n; part.visible = n > 0; part.instanceMatrix.needsUpdate = true; if (part.instanceColor) part.instanceColor.needsUpdate = true; } return n > 0;
}
let height = floor; export const setHeight = (action) => { height = action; };       // on a bridge it is higher than the ground

// ---------------------------------------------------------------- planes. Nobody sees a plane at ten kilometres on this map, so high ones are drawn much lower; their page says so

const tube = new T.CylinderGeometry(2, 2, 34, 10), nose = new T.ConeGeometry(2, 5, 10), end = new T.ConeGeometry(2, 9, 10); tube.rotateZ(Math.PI / 2); nose.rotateZ(-Math.PI / 2); nose.translate(19.5, 0, 0); end.rotateZ(Math.PI / 2); end.translate(-21.5, 0, 0);
const wing = (points, y) => { const one = new T.ExtrudeGeometry(new T.Shape(points.map(([x, z]) => new T.Vector2(x, z))), { depth: 0.6, bevelEnabled: false }); one.rotateX(Math.PI / 2); one.translate(0, y, 0); return one; };
function together(list) { const at = [], normal = []; for (const each of list) { const one = each.index ? each.toNonIndexed() : each; at.push(...one.attributes.position.array); normal.push(...one.attributes.normal.array); } const s = new T.BufferGeometry(); s.setAttribute("position", new T.Float32BufferAttribute(at, 3)); s.setAttribute("normal", new T.Float32BufferAttribute(normal, 3)); return s; }
const planes = fleet(together([tube, nose, end, box(5, 7, 0.6, -21, 1, 0), wing([[5, 0], [-3, 20], [-7, 20], [-5, 0], [-7, -20], [-3, -20]], 0), wing([[-18, 0], [-22, 8], [-25, 8], [-23, 0], [-25, -8], [-22, -8]], 1)]), 60); planes.material.side = T.DoubleSide; planes.material.emissive = new T.Color("#444c58");
const drawnHigh = (high) => (high <= 300 ? high : 300 + (high - 300) * 0.05);
function drawPlanes() {
  const list = live.on.planes ? live.now.planes : [], t = Date.now() / 1000; list.slice(0, 60).forEach((one, k) => { const gone = clamp(t - one.when, 0, 150) * one.speed; one.x = one.x0 + one.ux * gone; one.z = one.z0 + one.uz * gone; one.y = Math.max(floor(one.x, one.z), 0) + Math.max(25, drawnHigh(one.high ?? 300)); dummy.position.set(one.x, one.y, one.z); dummy.rotation.set(0, Math.atan2(-one.uz, one.ux), 0); dummy.scale.setScalar(clamp(camera.position.distanceTo(dummy.position) / 700, 0.8, 7) * (one.call ? 1 : 0.55)); dummy.updateMatrix(); planes.setMatrixAt(k, dummy.matrix); });
  planes.count = Math.min(60, list.length); planes.visible = planes.count > 0; planes.instanceMatrix.needsUpdate = true; return planes.count > 0;
}
onFrame(() => { const a = live.on.trains || body.count ? drawTrains() : false, b = live.on.planes || planes.count ? drawPlanes() : false, c = live.on.buses || coach.count ? drawBuses() : false; return a || b || c; });
// Small enough to tell apart, and each with a name.
export const moving = () => [...(live.on.trains ? live.now.trains : []), ...(live.on.buses ? live.now.buses : []), ...(live.on.planes ? live.now.planes : [])].filter((one) => one.y !== undefined);
export const planeName = (one) => (one.call ? "Flight " + one.call : "Small plane");

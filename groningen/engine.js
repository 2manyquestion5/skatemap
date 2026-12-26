// Taken over from Groundwork (harvester/groundwork/city/engine.js), made ready for a large city and for phones.
// The stage: the renderer, the camera that you hold, the light of the sun, and finding out what is under the mouse.
// It only draws when something moves, so a map that stands still costs nothing.

import * as T from "./vendor/three.module.js";

export const small = matchMedia("(pointer: coarse)").matches;      // a phone or a tablet: fewer pixels, smaller shadows, less far away
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = document.getElementById("view");
export const renderer = new T.WebGLRenderer({ canvas, antialias: !small, powerPreference: "high-performance" });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
export const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, 2, 60000);
scene.fog = new T.Fog("#cfd8dc", 1500, 6000);
export const uniforms = { uPick: { value: 0 }, uTime: { value: 0 }, uYear: { value: 9999 }, uChart: { value: 0 }, uGhost: { value: 0 }, uDim: { value: 0 }, uPhoto: { value: 0 }, uLeaf: { value: 1 }, uAutumn: { value: 0 }, uBloom: { value: 0 }, uNight: { value: 0 }, uAway: { value: 0 }, uEye: { value: new T.Vector3() } };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- drawing

let dirty = 3; const every = new Set();          // every: called for each picture; says true while it still moves
export const redraw = (frames = 2) => { dirty = Math.max(dirty, frames); };
export const onFrame = (action) => { every.add(action); return () => every.delete(action); };
// A move from 0 to 1. With calm on it is there at once.
export function move(seconds, action, easing = smooth) {
  return new Promise((done) => { let t = 0; const step = (gone) => { t = calm ? 1 : Math.min(1, t + gone / seconds); action(easing(t)); if (t >= 1) { every.delete(step); done(); return false; } return true; }; every.add(step); redraw(); });
}
let slow = 0, sharp = Math.min(devicePixelRatio || 1, small ? 1.6 : 2), last = 0; const least = 0.7;
function size() { renderer.setPixelRatio(sharp); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); redraw(); }
addEventListener("resize", size); size();
export const stats = { ms: 16 };
function frame(now) {
  requestAnimationFrame(frame); const real = now - last, gone = Math.min(0.06, real / 1000); last = now; let busy = false;
  for (const action of [...every]) if (action(gone, now)) busy = true;
  if (busy) dirty = Math.max(dirty, 2);
  if (!dirty) return; dirty--;
  uniforms.uTime.value += gone; if (lit) shine(); renderer.shadowMap.needsUpdate = lit && sun.castShadow; renderer.render(scene, camera);
  // Too slow for this computer: fewer pixels. It looks a little softer, and keeps moving.
  if (busy && real < 200) { stats.ms = mix(stats.ms, real, 0.08); if (stats.ms > 30) { if (++slow > 40 && sharp <= least) stats.slow = true; if (slow > 40 && sharp > least) { sharp = Math.max(least, sharp * 0.8); slow = 0; stats.ms = 16; size(); } } else slow = 0; }
}
export const start = () => requestAnimationFrame((now) => { last = now; frame(now); });

// ---------------------------------------------------------------- the camera: a point on the ground, how far, and from which side

export const eye = { x: 0, z: 0, far: 900, turn: 0.5, tilt: 0.75 };          // turn and tilt in radians; tilt 0 is flat, half pi straight down
export const goal = { ...eye };
let floor = () => 0, bounds = [-2000, -2000, 2000, 2000]; const NEAREST = 14, FURTHEST = innerWidth <= 640 ? 26000 : 16000;      // a narrow screen needs more room above a long street
let lifted = null; export const lift = (y) => { lifted = y ?? null; };   // flying along over a bridge
export function setFloor(action, box) { floor = action; bounds = box; }
const hold = (one) => { one.x = clamp(one.x, bounds[0], bounds[2]); one.z = clamp(one.z, bounds[1], bounds[3]); one.far = clamp(one.far, NEAREST, FURTHEST); one.tilt = clamp(one.tilt, 0.12, 1.55); };
// In 2D you always look straight down. Back in 3D the camera leans as it did before.
let above = null; export function fromAbove(yes) { if (yes === (above !== null)) return; if (yes) above = goal.tilt; else { goal.tilt = above; above = null; } redraw(); }
let flying = null, base = 0;
export function place() {
  const wanted = uniforms.uChart.value > 0.3 ? 0 : lifted ?? floor(eye.x, eye.z); base = Math.abs(wanted - base) > 30 ? wanted : mix(base, wanted, 0.2);
  const flat = Math.cos(eye.tilt) * eye.far, x = eye.x + Math.sin(eye.turn) * flat, z = eye.z + Math.cos(eye.turn) * flat;
  camera.position.set(x, Math.max(base + Math.sin(eye.tilt) * eye.far, floor(x, z) + 2), z); camera.lookAt(eye.x, base, eye.z);
  camera.near = clamp(eye.far * 0.02, 0.5, 40); camera.far = eye.far * 5 + 12000; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); uniforms.uEye.value.copy(camera.position);
}
onFrame((gone) => {
  if (flying) return true;
  if (above !== null) goal.tilt = 1.55; const part = calm ? 1 : 1 - Math.exp(-gone * 11); let off = 0;
  for (const key in eye) { const d = goal[key] - eye[key]; eye[key] += d * part; off += Math.abs(d) / (key === "far" ? eye.far : key === "x" || key === "z" ? eye.far : 1); }
  place(); return off > 0.0004;
});
// To another place in one curve: further away in the middle, so that you see where you go.
export async function fly(to, seconds = 1.7) {
  const from = { ...eye }, end = { ...goal, ...to, ...(above !== null ? { tilt: 1.55 } : {}) }; if (!Object.values(end).every(Number.isFinite)) return; hold(end); end.turn = from.turn + ((((end.turn - from.turn) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const way = Math.hypot(end.x - from.x, end.z - from.z), high = Math.max(from.far, end.far, Math.min(way * 0.9, 5000)), me = {}; flying = me; Object.assign(goal, end);
  await move(seconds, (t) => {
    if (flying !== me) return;
    for (const key of ["x", "z", "turn", "tilt"]) eye[key] = mix(from[key], end[key], t);
    const straight = Math.exp(mix(Math.log(from.far), Math.log(end.far), t)); eye.far = straight + (high - Math.max(from.far, end.far)) * Math.sin(Math.PI * t) ** 2; place();
  });
  if (flying === me) flying = null;
}
export const halt = () => { if (flying) { flying = null; Object.assign(goal, eye); } };

const ray = new T.Raycaster(), spot = new T.Vector2();
// The ground under a point of the screen. The land is nearly flat, so a few steps find it.
export function groundAt(px, py) {
  spot.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2); ray.setFromCamera(spot, camera); const { origin: o, direction: d } = ray.ray; if (d.y > -0.01) return null;
  let y = base; for (let n = 0; n < 6; n++) { const t = (y - o.y) / d.y; y = floor(o.x + d.x * t, o.z + d.z * t); }
  const t = (y - o.y) / d.y; return { x: o.x + d.x * t, y, z: o.z + d.z * t };
}
const fingers = new Map(); let held = null, moved = 0, onClick = () => {}, onHover = () => {}, onDouble = () => {}, hands = () => {}, onGrab = () => null, grip = null, holding = 0;
export const listen = (about) => { onClick = about.click ?? onClick; onHover = about.hover ?? onHover; onDouble = about.double ?? onDouble; hands = about.hands ?? hands; onGrab = about.grab ?? onGrab; };
// Something on the map that you can pull, such as the line of a trip: with a mouse right away, with a finger after holding it still for a moment.
// A dot that is there to be dragged comes along with a finger at once: onGrab is asked first with now.
const letGo = (cancelled) => { clearTimeout(holding); const one = grip; grip = null; one?.up(cancelled); return !!one; };
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("pointerdown", (event) => {
  halt(); hands(); canvas.focus({ preventScroll: true }); canvas.setPointerCapture(event.pointerId); fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); moved = fingers.size > 1 ? 99 : 0;
  held = { turning: event.button === 2 || event.button === 1 || event.ctrlKey || event.shiftKey, button: event.button };
  letGo(true); if (fingers.size > 1 || event.button !== 0 || held.turning) return; const { clientX: x, clientY: y } = event; if (event.pointerType === "mouse") grip = onGrab(x, y, false); else if ((grip = onGrab(x, y, true, true))) moved = 99; else holding = setTimeout(() => { if (fingers.size === 1 && moved < 9) { grip = onGrab(x, y, true); if (grip) moved = 99; } }, 420);
});
canvas.addEventListener("pointermove", (event) => {
  const old = fingers.get(event.pointerId); if (!old) { if (event.pointerType === "mouse") onHover(event.clientX, event.clientY); return; }
  const dx = event.clientX - old.x, dy = event.clientY - old.y; moved += Math.abs(dx) + Math.abs(dy); if (grip) { grip.move(event.clientX, event.clientY); fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); return redraw(); }
  if (fingers.size === 1) {
    if (held.turning) { goal.turn -= dx * 0.006; goal.tilt += dy * 0.005; }
    else if (moved > 4) { const a = groundAt(old.x, old.y), b = groundAt(event.clientX, event.clientY); if (a && b && Math.hypot(a.x - b.x, a.z - b.z) < eye.far) { goal.x += a.x - b.x; goal.z += a.z - b.z; if (!calm) { eye.x += (a.x - b.x) * 0.6; eye.z += (a.z - b.z) * 0.6; } } }
  } else if (fingers.size === 2) {
    const [a, b] = [...fingers].map(([id, one]) => (id === event.pointerId ? { x: event.clientX, y: event.clientY } : one)), [c, d] = [...fingers.values()];
    goal.far *= Math.hypot(c.x - d.x, c.y - d.y) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); goal.turn += Math.atan2(c.y - d.y, c.x - d.x) - Math.atan2(a.y - b.y, a.x - b.x); goal.tilt += dy * 0.0025;
  }
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY }); hold(goal); redraw();
});
let clicked = 0;
// A page that opens under your finger must not get the click that the browser sends after a tap on the map.
const onlyMap = () => { const stop = (e) => { if (e.target !== canvas) { e.stopPropagation(); e.preventDefault(); } off(); }, off = () => { removeEventListener("click", stop, true); removeEventListener("pointerdown", off, true); }; addEventListener("click", stop, true); addEventListener("pointerdown", off, true); setTimeout(off, 700); };
const up = (event) => {
  letGo(event.type === "pointercancel" || (event.pointerType === "mouse" && moved <= 5));
  if (!fingers.delete(event.pointerId) || event.type === "pointercancel" || moved > 5 || held.button !== 0) return;
  if (event.timeStamp - clicked < 320) { clicked = 0; return onDouble(event.clientX, event.clientY); }
  clicked = event.timeStamp; if (event.pointerType !== "mouse") onlyMap(); onClick(event.clientX, event.clientY);
};
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("pointerleave", () => onHover(-1, -1));
export function zoom(times, px = innerWidth / 2, py = innerHeight / 2) {
  halt(); const at = groundAt(px, py), before = goal.far; goal.far *= times; hold(goal); const part = 1 - goal.far / before;
  if (at && Math.hypot(at.x - goal.x, at.z - goal.z) < before * 2.5) { goal.x += (at.x - goal.x) * part; goal.z += (at.z - goal.z) * part; } hold(goal); redraw();
}
canvas.addEventListener("wheel", (event) => { event.preventDefault(); hands(); zoom(Math.exp(clamp(event.deltaY * (event.deltaMode ? 30 : 1), -240, 240) * 0.0016), event.clientX, event.clientY); }, { passive: false });
const keys = new Set(), WAYS = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
canvas.addEventListener("keydown", (event) => { const key = event.key.length === 1 ? event.key.toLowerCase() : event.key; if (event.metaKey || event.altKey || event.ctrlKey) return; if (WAYS[key] || "qerf+-=".includes(key)) { keys.add(key); halt(); event.preventDefault(); redraw(); } });
addEventListener("keyup", (event) => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key)); addEventListener("blur", () => keys.clear());
onFrame((gone) => {
  if (!keys.size) return false; const s = Math.sin(goal.turn), c = Math.cos(goal.turn);
  for (const key of keys) { const way = WAYS[key], step = goal.far * gone * 0.8; if (way) { goal.x += (way[0] * c + way[1] * s) * step; goal.z += (way[1] * c - way[0] * s) * step; } if (key === "q") goal.turn += gone * 1.4; if (key === "e") goal.turn -= gone * 1.4; if (key === "r") goal.tilt += gone * 0.8; if (key === "f") goal.tilt -= gone * 0.8; if (key === "+" || key === "=") goal.far *= 1 - gone; if (key === "-") goal.far *= 1 + gone; }
  hold(goal); return true;
});

// ---------------------------------------------------------------- light

const sun = new T.DirectionalLight("#fff", 3), sky = new T.HemisphereLight("#fff", "#887", 1.5), SHADOWS = small ? 1536 : 4096;
sun.castShadow = true; sun.shadow.mapSize.set(SHADOWS, SHADOWS); sun.shadow.bias = -0.0004; scene.add(sun, sun.target, sky);
const dome = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { top: { value: new T.Color() }, low: { value: new T.Color() }, glow: { value: new T.Color() }, sun: { value: new T.Vector3() } },
  vertexShader: "varying vec3 w; void main() { w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position * 100. + cameraPosition, 1.); }",
  fragmentShader: "varying vec3 w; uniform vec3 top, low, glow, sun; void main() { vec3 d = normalize(w); float s = max(dot(d, sun), 0.); vec3 c = mix(low, top, smoothstep(0., .5, d.y)) + glow * (pow(s, 7.) * .35 + smoothstep(.9994, .9998, s) * 1.5) * step(-.04, sun.y); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}" }));
dome.frustumCulled = false; dome.renderOrder = -10; dome.layers.set(1); camera.layers.enable(1); scene.add(dome);
// height of the sun, above, horizon, sunlight, how strong, light from the sky, from the ground, how strong
const HOURS = [[-14, "#0d1424", "#1a2437", "#5b6f9e", 0.35, "#5a6fa8", "#2a2b3a", 0.95], [-6, "#1d2b4d", "#5a5670", "#8a86a8", 0.3, "#7383b5", "#3a3745", 1.1], [-0.5, "#3f5f92", "#e9a27a", "#ff9a5c", 0.7, "#8fa0c8", "#63565a", 1.35], [6, "#6d9ac6", "#f3d3ae", "#ffc48a", 3.6, "#bccce6", "#9a8a7a", 2.1], [16, "#6fa8d6", "#dbe5e6", "#ffe3ba", 4.0, "#cfdeee", "#a89a86", 2.1], [60, "#5b9bd3", "#d9e6ea", "#fff6e2", 3.5, "#d6e6f2", "#a3977f", 1.65]].map((row) => row.map((one) => (typeof one === "string" ? new T.Color(one) : one)));
export const sunNow = { high: 30, way: 180, x: 0, y: 1, z: 0 };
export function setSun(high, way) {
  let k = HOURS.findIndex((row) => row[0] > high); k = k < 0 ? HOURS.length - 1 : Math.max(1, k); const a = HOURS[k - 1], b = HOURS[k], t = clamp((high - a[0]) / (b[0] - a[0]), 0, 1), blend = (n, into) => into.copy(a[n]).lerp(b[n], t);
  blend(1, dome.material.uniforms.top.value); blend(2, dome.material.uniforms.low.value); blend(3, sun.color); blend(3, dome.material.uniforms.glow.value); blend(5, sky.color); blend(6, sky.groundColor); scene.fog.color.copy(dome.material.uniforms.low.value); sky.intensity = mix(a[7], b[7], t);
  const up = high > -0.3, h = (Math.max(high, up ? 1.5 : 38) * Math.PI) / 180, w = (way * Math.PI) / 180; sun.intensity = mix(a[4], b[4], t) * (up ? smooth((high + 0.3) / 3) * 0.85 + 0.15 : 1);
  Object.assign(sunNow, { high, way, x: Math.sin(w) * Math.cos(h), y: Math.sin(h), z: -Math.cos(w) * Math.cos(h) }); sun.castShadow = up;
  const real = (high * Math.PI) / 180; dome.material.uniforms.sun.value.set(Math.sin(w) * Math.cos(real), Math.sin(real), -Math.cos(w) * Math.cos(real)); uniforms.uNight.value = 1 - smooth((high + 7) / 8); redraw();
}
const right = new T.Vector3(), upward = new T.Vector3(), way = new T.Vector3();
// The shadows are only worked out around where you look, and in steps of one dot, so that their edges do not crawl.
let lit = true; export const light = (yes) => { lit = yes; };       // the simple map has no light and no shadows
function shine() {
  const reach = clamp(eye.far * 1.15, 90, 1500), box = sun.shadow.camera; way.set(sunNow.x, sunNow.y, sunNow.z);
  const ahead = Math.min(reach * 0.35, eye.far * 0.3) * Math.cos(eye.tilt); let x = eye.x - Math.sin(eye.turn) * ahead, y = base, z = eye.z - Math.cos(eye.turn) * ahead;
  if (box.right !== reach) { box.left = box.bottom = -reach; box.right = box.top = reach; box.near = 1; box.far = 4200; box.updateProjectionMatrix(); sun.shadow.normalBias = (reach / SHADOWS) * 2.2; }
  right.set(0, 1, 0).cross(way).normalize(); upward.copy(way).cross(right); const dot = (2 * reach) / SHADOWS, a = right.x * x + right.y * y + right.z * z, b = upward.x * x + upward.y * y + upward.z * z, da = Math.round(a / dot) * dot - a, db = Math.round(b / dot) * dot - b;
  x += right.x * da + upward.x * db; y += right.y * da + upward.y * db; z += right.z * da + upward.z * db; sun.target.position.set(x, y, z); sun.position.set(x + way.x * 2000, y + way.y * 2000, z + way.z * 2000); sun.target.updateMatrixWorld();
  scene.fog.near = Math.max(1500, eye.far * 1.6); scene.fog.far = Math.max(7000, eye.far * 4.6);
}

// ---------------------------------------------------------------- what is there? Everything is drawn once more in a tiny picture, with numbers for colours.

const HALF = 6, WIDE = HALF * 2 + 1, tiny = new T.WebGLRenderTarget(WIDE, WIDE), found = new Uint8Array(WIDE * WIDE * 4), black = new T.Color(0, 0, 0), kept = new T.Color();
export function pick(px, py) {
  camera.setViewOffset(innerWidth, innerHeight, px - HALF, py - HALF, WIDE, WIDE); camera.layers.disable(1); uniforms.uPick.value = 1; renderer.getClearColor(kept);
  renderer.setRenderTarget(tiny); renderer.setClearColor(black, 0); renderer.clear(); renderer.shadowMap.needsUpdate = false; renderer.render(scene, camera); renderer.readRenderTargetPixels(tiny, 0, 0, WIDE, WIDE, found);
  renderer.setRenderTarget(null); renderer.setClearColor(kept, 1); uniforms.uPick.value = 0; camera.clearViewOffset(); camera.layers.enable(1);
  // Small things win from what is behind them when you nearly hit them.
  let best = null; for (let y = 0; y < WIDE; y++) for (let x = 0; x < WIDE; x++) { const k = (y * WIDE + x) * 4, kind = found[k]; if (!kind) continue; const away = Math.hypot(x - HALF, y - HALF) + (kind >= 100 && kind < 178 ? 4.5 : kind >= 178 ? 2 : 0); if ((kind >= 100 && kind < 178 && away > 5.2) || away > 8) continue; if (!best || away < best.away) best = { kind, n: found[k + 1] + found[k + 2] * 256, away }; }
  return best;
}
export { T };

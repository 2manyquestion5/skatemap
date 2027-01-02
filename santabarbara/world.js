// The city on the screen: squares of 500 metres that come and go while you move, on top of a light version of everything.
// Close by: every building with walls, trees, lamps and the ground half a metre sharp. Far away: a box for each building.

import { T, scene, uniforms, renderer, eye, redraw, onFrame, move, clamp, mix, setFloor, small } from "./engine.js";
import { unpack } from "./mesher-lib.js";
import { habit, looks, lying, dayOf } from "./seasons.js";

const known = ["groningen", "santa-barbara", "long-beach", "pasadena", "downtown-la"], asked = "santa-barbara";
export const CITY = known.includes(asked) ? asked : (() => { try { const last = localStorage.getItem("atlas3-city"); return known.includes(last) ? last : known[0]; } catch { return known[0]; } })();
export const CITIES = { groningen: "Groningen", "santa-barbara": "Santa Barbara", "long-beach": "Long Beach", pasadena: "Pasadena", "downtown-la": "Downtown LA" }, ROOT = "packs/" + CITY + "/";
const need = async (name) => { const answer = await fetch(ROOT + name); if (!answer.ok) throw new Error(name + " is not there"); return answer; };
export const [index, far] = await Promise.all([need("index.json").then((r) => r.json()), need("far.bin").then(unpack)]);
export const SIDE = index.side, BOX = index.box, sorts = index.sorts, NL = index.country === "nl";

// ---------------------------------------------------------------- places, there and back, and heights

const curve = (rows, a, b) => { const terms = []; for (let p = 0; p < 4; p++) for (let q = 0; q < 4 - p; q++) terms.push(a ** p * b ** q); return rows.map((row) => row.reduce((sum, k, n) => sum + k * terms[n], 0)); };
export const toMap = (lon, lat) => curve(index.to, (lon - index.lon) * 10, (lat - index.lat) * 10);
export const toEarth = (x, z) => curve(index.back, x / 10000, z / 10000);
export const inside = (x, z) => x > BOX[0] && x < BOX[2] && z > BOX[1] && z < BOX[3];
const squares = new Map(), between = (grid, wide, high, c, r) => { c = clamp(c, 0, wide - 1.001); r = clamp(r, 0, high - 1.001); const i = c | 0, j = r | 0, u = c - i, v = r - j, at = j * wide + i; return ((grid[at] * (1 - u) + grid[at + 1] * u) * (1 - v) + (grid[at + wide] * (1 - u) + grid[at + wide + 1] * u) * v) / 20; };
let flat = false; export const inPlain = () => flat;          // the simple map has no heights
export function floor(x, z) {
  return flat ? 0 : ground(x, z);
}
export function ground(x, z) {
  const i = Math.floor(x / SIDE), j = Math.floor(z / SIDE), one = squares.get(i + "_" + j);
  if (one?.data) return between(one.data.ground, SIDE / index.cell + 1, SIDE / index.cell + 1, (x - i * SIDE) / index.cell, (z - j * SIDE) / index.cell);
  return between(far.ground, far.columns, far.rows, (x - BOX[0]) / far.cell, (z - BOX[1]) / far.cell);
}
setFloor(floor, BOX);
let above = null, leveled = null; export const setAbove = (action, along) => { above = action; leveled = along; stirred(); }, height = (x, z) => (flat ? 0 : above?.(x, z) ?? floor(x, z));       // on top of a bridge, or just the ground

// ---------------------------------------------------------------- one way to change three's own materials, so that light, shadow and fog keep working

const NAMES = "uniform float uPick, uTime, uNight, uPhoto, uLeaves, uDim, uWalls, uYear, uSoft; uniform vec3 uEye;\nfloat grown(float y) { return y < 1. || uYear > 9000. ? 1. : clamp((uYear + 1. - y) / uSoft, 0., 1.); }\nfloat fresh(float y) { return y < 1. || uYear > 9000. ? 0. : clamp(1. - (uYear + 1. - y) / 11., 0., 1.); }\nfloat unsaid(float y) { return y < 1. && uYear < 9000. ? 1. : 0.; }\n";
Object.assign(uniforms, { uLeaves: { value: 0 }, uWalls: { value: 1 }, uSoft: { value: 0.001 } });
// The year a building was built, or 0 when nobody knows. The lists have 9999 and years like 1005 for that.
const LAST = +index.made.slice(0, 4) + 1; export const builtIn = (y) => (y >= 1200 && y <= LAST ? y : 0);
export function dress(mesh, about, more = {}) {
  const link = (dark) => (shader) => {
    Object.assign(shader.uniforms, uniforms, about.uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", () => "#include <common>\n" + NAMES + about.head + about.vertex).replace("#include <begin_vertex>", "vec3 transformed = place();");
    if (about.normal) shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", () => "vec3 objectNormal = " + about.normal + ";");
    let f = shader.fragmentShader.replace("#include <common>", () => "#include <common>\n" + NAMES + about.head + (about.fragment ?? "")).replace("#include <clipping_planes_fragment>", () => "#include <clipping_planes_fragment>\n" + (about.leave ?? ""));
    if (!dark) f = f.replace("#include <color_fragment>", () => "#include <color_fragment>\n" + about.colour).replace("#include <dithering_fragment>", () => "#include <dithering_fragment>\nif (uPick > .5) { " + (about.id ? "float n = floor(" + about.id + " + .5); gl_FragColor = vec4(uSlot / 255., mod(n, 256.) / 255., floor(n / 256.) / 255., 1.);" : "gl_FragColor = vec4(0.);") + " }");
    shader.fragmentShader = f;
  };
  const look = new T.MeshLambertMaterial(more), dark = new T.MeshDepthMaterial({ side: more.side ?? T.FrontSide }); look.onBeforeCompile = link(false); dark.onBeforeCompile = link(true);
  look.customProgramCacheKey = () => about.key; dark.customProgramCacheKey = () => about.key + "-dark"; mesh.material = look; mesh.customDepthMaterial = dark; return mesh;
}
const ball = (x, y, z, r) => new T.Sphere(new T.Vector3(x, y, z), r), chance = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const group = () => { const one = new T.Group(); scene.add(one); return one; };
export const parts = { houses: group(), land: group(), trees: group(), glow: group(), far: group(), over: group() };

// ---------------------------------------------------------------- buildings. The walls are drawn: nobody measured these windows

// The usual colour of walls for the time and the place. Real is only the shape, and the colour of the roof where there is a photo from above.
const hex = (one) => { const n = parseInt(one.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const WALLS = NL ? [[1850, ["#8a5a45", "#a3806a", "#d8cfbf", "#7a4a3a"]], [1920, ["#8c4a37", "#96523c", "#a65f45", "#7c4334"]], [1945, ["#8f4f38", "#a15e42", "#7b4636"]], [1970, ["#a98a6a", "#b09476", "#96704f", "#a3a096"]], [1990, ["#b08c6c", "#a9775a", "#c0ab90", "#8d6b58"]], [2005, ["#a8654a", "#c2a27e", "#8c5a48", "#cfc7b8"]], [9999, ["#7d6a60", "#b9b2a7", "#a8654a", "#5e5550", "#d5cfc4"]]]
  : [[9999, ["#dcd3c1", "#d6cab3", "#dfdacf", "#cfbea2", "#c9b597", "#dccfbc", "#c7c1b5"]]];
export function wallOf(year, n, use) { if (use === "industry" || use === "sport") return hex(["#a9adb0", "#b9bab4", "#8f979d"][Math.floor(chance(n) * 3)]); const list = WALLS.find(([to]) => (year || 1960) <= to)[1]; return hex(list[Math.floor(chance(n + 0.3) * list.length)]); }
const ROOF = NL ? ["#8a5a48", "#6f6b69", "#7a7674", "#94634c"] : ["#b56a4c", "#c9bfae", "#a9a296", "#b8755a"];
const HOUSE = {
  key: "house", head: "varying vec3 vRoof, vWalls, vAt; varying vec4 vWall; varying float vTop, vNumber, vUse, vMark, vFresh, vUnsaid; uniform float uSlot, uAirOn; uniform sampler2D uAir, uWide; uniform vec4 uAirAt, uWideAt;\n",
  vertex: "attribute vec4 aWall; attribute float aNumber, aRoof; attribute vec3 aTone, aBrick; attribute float aUse, aMark, aYear; uniform vec3 uTile; uniform float uGrow; vec3 place() { float up = uGrow * grown(aYear); vFresh = fresh(aYear); vUnsaid = unsaid(aYear); vRoof = aTone; vWalls = aBrick; vWall = aWall; vTop = aRoof; vNumber = aNumber; vUse = aUse; vMark = aMark; vec3 p = position + uTile; vAt = p; p.y -= (1. - up) * max(aWall.y, 0.); return up > 0. ? p : vec3(0., -999., 0.); }\n",
  fragment: `float box(vec2 p, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, p) * (1. - smoothstep(b - w, b + w, p)); return s.x * s.y; }
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 walls(vec3 c, float away) {
    float u = vWall.x, v = vWall.y, h = vWall.w; bool door = vWall.z < 0.; float len = abs(vWall.z); vec2 w = max(vec2(fwidth(u), fwidth(v)) * .7, vec2(.004));
    float near = 1. - smoothstep(25., 70., away); if (near > 0. && vUse < 6.5) { vec2 q = vec2(u / ${NL ? ".22" : ".5"}, v / ${NL ? ".065" : ".5"}); q.x += .5 * mod(floor(q.y), 2.); float seam = max(1. - smoothstep(.02, .1, abs(fract(q.y) - .5) * -1. + .5), 1. - smoothstep(.01, .05, .5 - abs(fract(q.x) - .5))); c *= 1. + ((grain(q) - .5) * .16 - seam * .1) * near * ${NL ? "1." : ".25"}; }
    float show = 1. - smoothstep(500., 1100., away); if (vUse > 10.5 || h < 2.4 || len < 2. || show <= 0.) return c;                    // a shed or a very low wall has no windows
    if (abs(vUse - 10.) < .5) {          // a church: a few tall narrow windows with a round top
      float cols1 = max(1., floor(len / 5.5)), wide1 = len / cols1, x = abs(fract(u / wide1) - .5) * wide1, top = h * .74, low1 = h * .3; if (h < 6.) return c; float r = min(wide1 * .16, .95), edge = r * sqrt(clamp(1. - max(0., v - top + r * 1.6) / (r * 1.6), 0., 1.)), pane1 = (1. - smoothstep(edge - w.x, edge + w.x, x)) * smoothstep(low1 - w.y, low1 + w.y, v) * step(v, top); return mix(c, vec3(.2, .25, .3), pane1 * show * .9); }
    bool big = vUse > 1.5 && vUse < 2.5, plain = vUse > 6.5 && vUse < 7.5; float floors = max(1., floor(h / (plain ? 5. : 3.05) + .25)), tall = h / floors, cols = max(1., floor(len / (plain ? 6. : 2.7))), wide = len / cols;
    float level = floor(v / tall), col = floor(u / wide); if (v < 0. || level >= floors) return c * mix(1., .82, step(v, .0)); vec2 p = vec2(fract(u / wide) * wide, fract(v / tall) * tall);
    float half1 = min(wide * .34, big && level < .5 ? wide * .45 : .72), low = big && level < .5 ? .35 : plain ? tall * .6 : .85, up = min(tall - .3, plain ? tall * .85 : low + 1.5); vec2 a = vec2(wide * .5 - half1, low), b = vec2(wide * .5 + half1, up);
    bool here = door && level < .5 && abs(col - floor(cols * .5)) < .5; vec3 glass = mix(vec3(.17, .22, .27), vec3(.45, .55, .62), clamp(p.y / tall, 0., 1.) * .7 + grain(vec2(col, level) + vNumber) * .25);
    if (here) { float d = box(p, vec2(wide * .5 - .55, .0), vec2(wide * .5 + .55, min(tall - .3, 2.3)), w); return mix(c, mix(vec3(.12, .2, .17), vec3(.35, .13, .1), grain(vec2(vNumber, 3.))), d * show); }
    float frame = box(p, a - .09, b + .09, w), pane = box(p, a, b, w); c = mix(c, vec3(.9, .88, .83), frame * show * .9); return mix(c, glass, pane * show);
  }\n`,
  colour: "float away = distance(vAt, uEye); vec3 c = vTop > .5 ? vRoof : vWalls; if (vTop > .5 && uPhoto * uAirOn > .5) { vec2 q = (vAt.xz - uAirAt.xy) / uAirAt.zw, e = abs(q - .5); c = max(e.x, e.y) < .5 || uWideAt.z < 1. ? texture2D(uAir, q).rgb : texture2D(uWide, (vAt.xz - uWideAt.xy) / uWideAt.zw).rgb; } if (vTop < .5) { c = mix(c, vec3(dot(c, vec3(.3, .5, .2))), .22); if (uWalls > .5) c = walls(c, away); c *= mix(.74, 1., smoothstep(-.5, 5., vWall.y)); } c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * .75 + .2, uDim * .8); c = mix(c, vec3(.78, .28, .08), vFresh * .75); c = mix(c, vec3(.74, .75, .77), vUnsaid * .8); c = mix(c, vec3(1., .35, .22), step(.5, vMark) * .75); diffuseColor.rgb = c;", id: "vNumber",
};
const linear = (v) => { v /= 255; return Math.round(255 * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); };
const farAir = { uAir: { value: null }, uAirOn: { value: 0 }, uAirAt: { value: new T.Vector4() } }, airOf = (one) => ({ uAir: { value: one.air ?? nothing }, uAirOn: { value: one.air ? 1 : 0 }, uAirAt: { value: new T.Vector4(one.x, one.z, SIDE, SIDE) }, uWide: farAir.uAir, uWideAt: farAir.uAirAt });          // a roof over the edge of its square takes the wide photo there
const nothing = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); nothing.needsUpdate = true; farAir.uAir.value = nothing;
function houseMesh(one, made) {
  const { mesh, data } = made, count = mesh.house.length; if (!count) return null;
  const tone = new Uint8Array(count * 3), brick = new Uint8Array(count * 3), use = new Uint8Array(count), number = new Float32Array(count), built = new Uint16Array(count), colours = new Map();
  for (let k = 0; k < count; k++) {
    const n = mesh.house[k]; let own = colours.get(n);
    if (!own) { const has = data.roof[n * 3] + data.roof[n * 3 + 1] + data.roof[n * 3 + 2] > 30, r = has ? [0, 1, 2].map((q) => Math.min(214, data.roof[n * 3 + q] * 0.98 + 4)) : hex(ROOF[Math.floor(chance(n + 0.7) * ROOF.length)]); const use1 = index.uses[data.use[n]], old = use1 === "meeting" && data.year[n] && data.year[n] < 1900 && data.high[n] > 90; own = [r.map(linear), wallOf(data.year[n], n + one.i * 31 + one.j * 17, use1).map(linear), old ? index.uses.indexOf("church") : data.use[n]]; colours.set(n, own); }
    tone.set(own[0], k * 3); brick.set(own[1], k * 3); use[k] = own[2]; number[k] = n; built[k] = builtIn(data.year[n]);
  }
  const shape = new T.BufferGeometry(), ways = new T.InterleavedBuffer(mesh.way, 4); shape.setAttribute("position", new T.BufferAttribute(mesh.spot, 3)); shape.setAttribute("normal", new T.InterleavedBufferAttribute(ways, 3, 0, true)); shape.setAttribute("aRoof", new T.InterleavedBufferAttribute(ways, 1, 3, true));
  shape.setAttribute("aWall", new T.BufferAttribute(mesh.wall, 4)); shape.setAttribute("aTone", new T.BufferAttribute(tone, 3, true)); shape.setAttribute("aBrick", new T.BufferAttribute(brick, 3, true)); shape.setAttribute("aUse", new T.BufferAttribute(use, 1)); shape.setAttribute("aNumber", new T.BufferAttribute(number, 1)); shape.setAttribute("aMark", new T.BufferAttribute(new Uint8Array(count), 1)); shape.setAttribute("aYear", new T.BufferAttribute(built, 1));
  shape.boundingSphere = ball(one.cx, floor(one.cx, one.cz) + 15, one.cz, 430); const own = { uTile: { value: new T.Vector3(one.cx, 0, one.cz) }, uSlot: { value: 100 + one.slot }, uGrow: { value: 0 }, ...airOf(one) }, out = dress(new T.Mesh(shape), { ...HOUSE, uniforms: own }); out.castShadow = out.receiveShadow = true; out.own = own; return out;
}
// From far away: one box for each building, in blocks of two kilometres.
{
  const n = far.box.length / 7, blocks = new Map(), least = small ? 160 : 0;
  for (let k = 0; k < n; k++) { const [x, z, long, wide] = far.box.subarray(k * 7, k * 7 + 4); if (long * wide < least) continue; const key = Math.floor(x / SIDE) + "_" + Math.floor(z / SIDE); if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(k); }
  const plain = new T.BoxGeometry(1, 1, 1); plain.translate(0, 0.5, 0);
  parts.farBoxes = new Map();
  for (const [key, list] of blocks) {
    const [i, j] = key.split("_").map(Number), at = new Float32Array(list.length * 4), size = new Float32Array(list.length * 4), tone = new Uint8Array(list.length * 3); list.forEach((k, q) => { const [x, z, long, wide, turn, foot, high] = far.box.subarray(k * 7, k * 7 + 7); at.set([x, foot, z, turn], q * 4); size.set([long, high, wide, 0], q * 4); const has = far.roof[k * 3] + far.roof[k * 3 + 1] + far.roof[k * 3 + 2] > 30; tone.set((has ? [...far.roof.subarray(k * 3, k * 3 + 3)].map((v) => Math.min(214, v * 0.98 + 4)) : hex(ROOF[Math.floor(chance(k) * ROOF.length)])).map(linear), q * 3); });
    const shape = new T.InstancedBufferGeometry(); shape.setIndex(plain.index); shape.setAttribute("position", plain.attributes.position); shape.setAttribute("normal", plain.attributes.normal); shape.instanceCount = list.length; shape.setAttribute("aAt", new T.InstancedBufferAttribute(at, 4)); shape.setAttribute("aSize", new T.InstancedBufferAttribute(size, 4)); shape.setAttribute("aTone", new T.InstancedBufferAttribute(tone, 3, true));
    shape.boundingSphere = ball((i + 0.5) * SIDE, floor((i + 0.5) * SIDE, (j + 0.5) * SIDE), (j + 0.5) * SIDE, 450);
    const mesh = dress(new T.Mesh(shape), { key: "far", uniforms: farAir, head: "varying vec3 vTone; varying vec2 vPlace; varying float vUp, vLid, vFresh, vUnsaid; uniform sampler2D uAir; uniform float uAirOn; uniform vec4 uAirAt;\n", normal: "vec3(normal.x * cos(aAt.w) + normal.z * sin(aAt.w), normal.y, normal.z * cos(aAt.w) - normal.x * sin(aAt.w))", vertex: "attribute vec4 aAt, aSize; attribute vec3 aTone; vec3 place() { float up = grown(aSize.w); vFresh = fresh(aSize.w); vUnsaid = unsaid(aSize.w); if (up <= 0.) return vec3(0., -999., 0.); vec3 p = position * aSize.xyz; p.y *= up; vTone = normal.y > .5 ? aTone : " + (NL ? "vec3(.33, .21, .15)" : "vec3(.72, .64, .5)") + "; vUp = position.y; vLid = normal.y; vPlace = vec2(aAt.x + p.x * cos(aAt.w) + p.z * sin(aAt.w), aAt.z + p.z * cos(aAt.w) - p.x * sin(aAt.w)); return vec3(aAt.x + p.x * cos(aAt.w) + p.z * sin(aAt.w), aAt.y + p.y - (1. - position.y) * 2., aAt.z + p.z * cos(aAt.w) - p.x * sin(aAt.w)); }\n", colour: "vec3 c = vTone; if (uPhoto * uAirOn > .5) c = texture2D(uAir, (vPlace - uAirAt.xy) / uAirAt.zw).rgb * (vLid > .5 ? 1. : .8); c = mix(c, vec3(.78, .28, .08), vFresh * .75); c = mix(c, vec3(.74, .75, .77), vUnsaid * .8); diffuseColor.rgb = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * .75 + .2, uDim * .8);" }); mesh.receiveShadow = true; mesh.castShadow = false; mesh.list = list; parts.far.add(mesh); parts.farBoxes.set(key, mesh);
  }
}

// The years. The boxes far away get theirs when you ask for it; the houses close by have it already.
let past = false; export async function loadYears() { const got = await need("years.bin").then(unpack); for (const mesh of parts.farBoxes.values()) { const size = mesh.geometry.attributes.aSize; mesh.list.forEach((k, q) => { size.array[q * 4 + 3] = got.year[k]; }); size.needsUpdate = true; } redraw(3); return got; }
// Null is today. With soft the buildings rise while it plays. A photo and coloured streets are from now, so they go away.
export function showYear(y, soft = false) { past = y !== null; uniforms.uYear.value = y ?? 9999; uniforms.uSoft.value = soft ? 5 : 0.001; uniforms.uPhoto.value = photo && !past ? 1 : 0; parts.over.visible = !past; redraw(3); }

// ---------------------------------------------------------------- the ground

const loader = new T.ImageBitmapLoader(); loader.setOptions({ imageOrientation: "none", premultiplyAlpha: "none", colorSpaceConversion: "none" });
export async function picture(name, numbers) { const one = new T.Texture(await loader.loadAsync(ROOT + name)); one.flipY = false; if (numbers) { one.format = T.RedFormat; one.minFilter = one.magFilter = T.NearestFilter; one.generateMipmaps = false; } else { one.colorSpace = T.SRGBColorSpace; one.anisotropy = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy()); } one.needsUpdate = true; return one; }
const KIND = Object.fromEntries(index.kinds.map((name, n) => [name, n]));
const LAND = {
  key: "land", head: "varying vec3 vAt;\n", vertex: "vec3 place() { vAt = position; return position; }\n", normal: "normal",
  fragment: `uniform sampler2D uKind, uFall, uAir; uniform float uSharp, uAirOn; uniform vec4 uBox;
  float line(float v, float w) { float d = abs(fract(v - .5) - .5); return 1. - smoothstep(w, w + fwidth(v) * 1.2, d); }
  float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
  float joints(int k, vec2 p) {
    if (k == ${KIND.bricks}) { vec2 q = p / vec2(.2, .1); q.x += .5 * mod(floor(q.y), 2.); return max(line(q.x, .04), line(q.y, .07)); }
    if (k == ${KIND.concrete_blocks} || k == ${KIND.blocks}) { vec2 q = p / vec2(.21, .105); q.x += .5 * mod(floor(q.y), 2.); return max(line(q.x, .035), line(q.y, .06)); }
    if (k == ${KIND.tiles}) { vec2 q = p / .3; q.x += .5 * mod(floor(q.y), 2.); return max(line(q.x, .02), line(q.y, .02)); }
    if (k == ${KIND.concrete}) { vec2 q = p / 2.; return max(line(q.x, .006), line(q.y, .006)); }
    return 0.; }\n`,
  colour: `vec2 at = (vAt.xz - uBox.xy) / uBox.zw; float away = distance(vAt, uEye); vec3 c = diffuseColor.rgb; int kind = uSharp > .5 ? int(texture2D(uKind, at).r * 255. + .5) : -1;
  if (uPhoto * uAirOn > .5) c = texture2D(uAir, at).rgb; else {
  float seen = (1. - smoothstep(30., 85., away)) * uSharp; if (seen > 0.) c *= 1. - joints(kind, vAt.xz) * .28 * seen;
  float rough = (1. - smoothstep(60., 260., away)) * uSharp; if (rough > 0.) c *= 1. + (grain(vAt.xz * (kind == ${KIND.green} ? 6. : 14.)) - .5) * (kind == ${KIND.green} || kind == ${KIND.beach} ? .18 : .06) * rough;
  if (kind == ${KIND.water}) { float r = sin(vAt.x * .9 + uTime * 1.1 + sin(vAt.z * .35)) * sin(vAt.z * 1.3 - uTime * .8); vec3 to = normalize(uEye - vAt); c = mix(vec3(.06, .17, .21), vec3(.42, .55, .6), pow(1. - max(to.y, 0.), 3.) * .75) + r * .02 * (1. - smoothstep(60., 260., away)); }
  else if (uSharp > .5 && uLeaves > 0. && kind != ${KIND.building}) { float lies = texture2D(uFall, at).r; float leaf = step(1. - lies * .9, grain(vAt.xz * 5.) * .8 + .2 * grain(vAt.xz * 1.3)); vec3 tint = mix(vec3(.42, .2, .05), vec3(.62, .4, .08), grain(vAt.xz * 5. + 7.)); c = mix(c, tint, leaf * (1. - smoothstep(120., 420., away)) * .85); c = mix(vec3(dot(c, vec3(.3, .5, .2))) * .8 + .15, vec3(.95, .42, .05), smoothstep(.03, .75, lies)); }
  else if (uSharp < .5 && uLeaves > 0.) c = vec3(dot(c, vec3(.3, .5, .2))) * .8 + .15; }
  diffuseColor.rgb = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * .8 + .12, uDim * .7);`,
};
// Every square reads its heights from its own numbers, also on its edges, where the numbers of the neighbour are the same. A detailed square and a rough one do not
// agree there, so from every edge with a neighbour hangs a strip that closes the gap.
const STRIP = 25, SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]], FAR_STEPS = 10, NEAR_STEPS = SIDE / index.cell;
function landMesh(west, north, side, steps, map, kind, box, high) {
  const n1 = steps + 1, rim = SIDES.filter(([i, j]) => squares.has(Math.round(west / side + i) + "_" + Math.round(north / side + j))).map(([i, j]) => Array.from({ length: n1 }, (_, k) => (i ? k * n1 + (i > 0 ? steps : 0) : (j > 0 ? steps * n1 : 0) + k))), all = n1 * n1 + rim.length * n1;
  const spots = new Float32Array(all * 3), uv = new Float32Array(all * 2), order = new Uint32Array(steps * steps * 6 + rim.length * steps * 12), shape = new T.BufferGeometry(); let o = 0;
  for (let r = 0, n = 0; r < n1; r++) for (let c = 0; c < n1; c++, n++) { const x = west + (c / steps) * side, z = north + (r / steps) * side; spots.set([x, high(c, r), z], n * 3); uv.set([(x - box[0]) / box[2], (z - box[1]) / box[3]], n * 2); if (r < steps && c < steps) { order.set([n, n + n1, n + 1, n + 1, n + n1, n + n1 + 1], o); o += 6; } }
  rim.forEach((edge, s) => edge.forEach((n, k) => { const m = n1 * n1 + s * n1 + k; spots.set([spots[n * 3], spots[n * 3 + 1] - STRIP, spots[n * 3 + 2]], m * 3); uv.set([uv[n * 2], uv[n * 2 + 1]], m * 2); if (k < steps) { const b = edge[k + 1]; order.set([n, m, b, b, m, m + 1, n, b, m, b, m + 1, m], o); o += 12; } }));
  shape.setAttribute("position", new T.BufferAttribute(spots, 3)); shape.setAttribute("uv", new T.BufferAttribute(uv, 2)); shape.setIndex(new T.BufferAttribute(order, 1)); shape.computeVertexNormals(); shape.rim = rim;
  const own = { uKind: { value: kind ?? nothing }, uFall: { value: nothing }, uSharp: { value: kind ? 1 : 0 }, uBox: { value: new T.Vector4(...box) }, ...(kind ? airOf(squareAt(west + 1, north + 1)) : farAir) }, mesh = dress(new T.Mesh(shape), { ...LAND, uniforms: own }, { map }); mesh.receiveShadow = true; mesh.own = own; return mesh;
}
// Light on the edges: which way the ground slopes there, from the heights on both sides, so that two squares get the same answer. high(c, r) may be null where nothing is known.
function lightEdges(shape, steps, side, high) {
  const n1 = steps + 1, normal = shape.attributes.normal, one = new T.Vector3(), slope = (here, a, b) => (a === null ? (b === null ? 0 : 2 * (here - b)) : b === null ? 2 * (a - here) : a - b);
  for (let k = 0; k < n1; k++) for (const [c, r] of [[0, k], [steps, k], [k, 0], [k, steps]]) { const here = high(c, r); one.set(slope(here, high(c - 1, r), high(c + 1, r)), (2 * side) / steps, slope(here, high(c, r - 1), high(c, r + 1))).normalize(); normal.setXYZ(r * n1 + c, one.x, one.y, one.z); }
  shape.rim.forEach((edge, s) => edge.forEach((n, k) => normal.setXYZ(n1 * n1 + s * n1 + k, normal.getX(n), normal.getY(n), normal.getZ(n)))); normal.needsUpdate = true;
}
// The height of a point of the detailed grid, counted over the whole city. A point on an edge is in more than one square; any of them will do.
function known1(c, r) {
  const i = Math.floor(c / NEAR_STEPS), j = Math.floor(r / NEAR_STEPS);
  for (const a of c % NEAR_STEPS ? [i] : [i, i - 1]) for (const b of r % NEAR_STEPS ? [j] : [j, j - 1]) { const data = squares.get(a + "_" + b)?.data; if (data) return data.ground[(r - b * NEAR_STEPS) * (NEAR_STEPS + 1) + c - a * NEAR_STEPS] / 20; }
  return null;
}
// A new square also changes the light on the edges of the squares around it.
function lightAround(one) { for (let i = one.i - 1; i <= one.i + 1; i++) for (let j = one.j - 1; j <= one.j + 1; j++) { const land = squares.get(i + "_" + j)?.land; if (land) lightEdges(land.geometry, NEAR_STEPS, SIDE, (c, r) => known1(i * NEAR_STEPS + c, j * NEAR_STEPS + r)); } }
// Water that lies under a bridge, where the picture of the ground shows a road.
export function waterMesh(shape) { const one = new T.DataTexture(new Uint8Array([KIND.water]), 1, 1, T.RedFormat); one.needsUpdate = true; const mesh = dress(new T.Mesh(shape), { ...LAND, uniforms: { uKind: { value: one }, uFall: { value: nothing }, uSharp: { value: 1 }, uBox: { value: new T.Vector4(0, 0, 1, 1) }, uAir: { value: nothing }, uAirOn: { value: 0 } } }, { color: "#4f8091", polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); mesh.receiveShadow = true; return mesh; }
let beyond = null; const farMap = await picture("far.webp"), [tall, wide1] = [farMap.image.height * 8, farMap.image.width * 8];
for (const [i, j] of index.squares) { const one = { i, j, name: i + "_" + j, x: i * SIDE, z: j * SIDE, cx: (i + 0.5) * SIDE, cz: (j + 0.5) * SIDE, slot: -1, state: "far" }; squares.set(one.name, one); }
for (const one of squares.values()) { const high = (c, r) => ground(one.x + (c / FAR_STEPS) * SIDE, one.z + (r / FAR_STEPS) * SIDE); one.far = landMesh(one.x, one.z, SIDE, FAR_STEPS, farMap, null, [BOX[0], BOX[1], wide1, tall], high); lightEdges(one.far.geometry, FAR_STEPS, SIDE, high); parts.land.add(one.far); }
// What lies beyond the map: the sea, or for a city without one just dry ground, as low as the lowest street.
const INLAND = CITY === "pasadena" || CITY === "downtown-la";
{ const under = new T.Mesh(new T.CircleGeometry(60000, 64).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: NL ? "#a9b48c" : INLAND ? "#b3a88d" : "#4f7f90" })); let low = INLAND ? Infinity : 0; for (const v of far.ground) if (v / 20 < low) low = v / 20; under.position.y = NL ? -9 : INLAND ? low - 0.5 : Math.min(-1.5, low - 0.5); scene.add(under); beyond = under; }

// ---------------------------------------------------------------- trees

const paint = (shape, n) => { const flat = shape.index ? shape.toNonIndexed() : shape; flat.setAttribute("aPart", new T.Float32BufferAttribute(new Float32Array(flat.attributes.position.count).fill(n), 1)); return flat; };
function join(list) { const shape = new T.BufferGeometry(); for (const name of ["position", "normal", "aPart"]) { const size = list[0].attributes[name].itemSize, all = new Float32Array(list.reduce((s, one) => s + one.attributes[name].count * size, 0)); let at = 0; for (const one of list) { all.set(one.attributes[name].array, at); at += one.attributes[name].count * size; } shape.setAttribute(name, new T.BufferAttribute(all, size)); } return shape; }
function crown(form) {
  if (form === 3) { const fronds = []; for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283, tip = [Math.cos(a), k % 2 ? -0.35 : 0.05, Math.sin(a)], side = [-Math.sin(a) * 0.14, 0, Math.cos(a) * 0.14], mid = tip.map((v, q) => v * 0.55 + (q === 1 ? 0.28 : 0)), one = new T.BufferGeometry(); one.setAttribute("position", new T.Float32BufferAttribute([0, 0, 0, mid[0] + side[0], mid[1], mid[2] + side[2], mid[0] - side[0], mid[1], mid[2] - side[2], mid[0] + side[0], mid[1], mid[2] + side[2], ...tip, mid[0] - side[0], mid[1], mid[2] - side[2]], 3)); one.computeVertexNormals(); fronds.push(paint(one, 1)); } return join([...fronds, paint(new T.CylinderGeometry(0.75, 1, 1, 5, 1, true), 0)]); }
  const shape = form === 1 ? new T.ConeGeometry(1, 1, 7, 2) : new T.IcosahedronGeometry(1, small ? 0 : 1), at = shape.attributes.position; if (form !== 1) for (let n = 0; n < at.count; n++) { const x = at.getX(n), y = at.getY(n), z = at.getZ(n), k = 0.84 + 0.28 * chance(Math.round(x * 50) * 3 + Math.round(y * 50) * 7 + Math.round(z * 50) * 13); at.setXYZ(n, x * k, y * 0.5 * k, z * k); } shape.computeVertexNormals(); return join([paint(shape, 1), paint(new T.CylinderGeometry(0.7, 1, 1, 5, 1, true), 0)]);
}
const crowns = [0, 1, 2, 3].map(crown), TREE = { key: "tree", head: "varying float vPart, vNumber; varying vec3 vIn, vAt, vLeaf, vTint; uniform float uSlot;\n", normal: "normal",
  vertex: "attribute float aPart, aNo; attribute vec4 aAt; attribute vec4 aLook; attribute vec3 aTint; vec3 place() { float h = aAt.w, form = aLook.w, r = form > 2.5 ? clamp(h * .22, 1.4, 3.2) : form > 1.5 ? h * .17 : form > .5 ? h * .2 : min(7., h * .34), low = form > 2.5 ? .92 : form > 1.5 ? .22 : form > .5 ? .12 : .3; vPart = aPart; vNumber = aNo; vIn = position * 3.; vAt = aAt.xyz; vLeaf = aLook.xyz; vTint = aTint; float turn = aNo * 2.4; vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz; if (aPart > .5) return form > 2.5 ? vec3(aAt.x + q.x * r, aAt.y + h * low + position.y * r, aAt.z + q.y * r) : vec3(aAt.x + q.x * r, aAt.y + h * (low + (position.y + .5) * (1. - low)), aAt.z + q.y * r); float w = max(.13, h * (form > 2.5 ? .014 : .02)); return vec3(aAt.x + q.x * w, aAt.y - .4 + (position.y + .5) * (h * (form > 2.5 ? low : low + .22) + .4), aAt.z + q.y * w); }\n",
  fragment: "float cell(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n", leave: "if (vPart > .5 && cell(vIn * 5. + 20.) > mix(.3, 1.01, max(vLeaf.x, vLeaf.z))) discard;",
  colour: "vec3 c = mix(vec3(.25, .2, .155), vTint, smoothstep(0., .45, max(vLeaf.x, vLeaf.z))); diffuseColor.rgb = vPart > .5 ? c * (.78 + .44 * cell(vIn * 2. + 9.)) : vec3(.2, .145, .1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * .8 + .1, uDim * .75);", id: "vNumber" };
export let today = new Date(); let day = dayOf(today); const GREENS = [[0.13, 0.27, 0.09], [0.24, 0.36, 0.11], [0.17, 0.3, 0.12]], toLinear = (one) => hex(one).map((v) => linear(v) / 255);
const lookOf = new Map(); function lookFor(sort) { if (!lookOf.has(sort)) { const one = habit(sorts[sort]?.[0], index.country), now = looks(one, day), green = one.ever ? (one.form === 3 ? [0.16, 0.27, 0.1] : [0.09, 0.2, 0.1]) : GREENS[sort % 3], gold = one.gold ? toLinear(one.gold) : green, blossom = one.bloom ? toLinear(one.bloom[2]) : green; let tint = green.map((v, k) => mix(v, gold[k], now.turn)); tint = tint.map((v, k) => mix(v, blossom[k], now.bloom)); lookOf.set(sort, { ...now, tint, one }); } return lookOf.get(sort); }
function treeMeshes(one) {
  const { data } = one, count = data.trees, forms = [[], [], [], []]; for (let n = 0; n < count; n++) forms[habit(sorts[data.treeSort[n]]?.[0], index.country).form].push(n); one.trees = [];
  forms.forEach((list, form) => { if (!list.length) return; const shape = new T.InstancedBufferGeometry(), at = new Float32Array(list.length * 4); for (const [name, value] of Object.entries(crowns[form].attributes)) shape.setAttribute(name, value.clone()); shape.instanceCount = list.length; list.forEach((n, k) => { const x = one.cx + data.tree[n * 2] / 100, z = one.cz + data.tree[n * 2 + 1] / 100; at.set([x, floor(x, z), z, (data.treeHigh[n] / 5) * (0.93 + chance(n) * 0.14)], k * 4); });
    shape.setAttribute("aAt", new T.InstancedBufferAttribute(at, 4)); shape.setAttribute("aNo", new T.InstancedBufferAttribute(new Float32Array(list), 1)); shape.setAttribute("aLook", new T.InstancedBufferAttribute(new Float32Array(list.length * 4), 4)); shape.setAttribute("aTint", new T.InstancedBufferAttribute(new Float32Array(list.length * 3), 3)); shape.boundingSphere = ball(one.cx, floor(one.cx, one.cz) + 10, one.cz, 400);
    const mesh = dress(new T.Mesh(shape), { ...TREE, uniforms: { uSlot: { value: 178 + one.slot } } }, { side: T.DoubleSide }); mesh.castShadow = !small; mesh.receiveShadow = true; mesh.list = list; mesh.form = form; one.trees.push(mesh); parts.trees.add(mesh); }); dressTrees(one);
}
function dressTrees(one) { for (const mesh of one.trees ?? []) { const look = mesh.geometry.attributes.aLook, tint = mesh.geometry.attributes.aTint; mesh.list.forEach((n, k) => { const now = lookFor(one.data.treeSort[n]), own = 0.9 + chance(n + 0.2) * 0.2; look.array.set([now.leaf, now.turn, now.bloom, mesh.form], k * 4); tint.array.set(now.tint.map((v) => v * own), k * 3); }); look.needsUpdate = tint.needsUpdate = true; } }

// The leaves on the ground: an estimate for every 5 metres, from the kind, the size and the day. The wind of the day pushes them to one side.
const GRID = 100, wind = { x: 0, z: 0 }, lies = new Map(); const lyingFor = (sort) => { if (!lies.has(sort)) lies.set(sort, lying(habit(sorts[sort]?.[0], index.country), day)); return lies.get(sort); };
function fallMap(one) {
  const { data } = one, sum = new Float32Array(GRID * GRID), cell = SIDE / GRID;
  for (let n = 0; n < data.trees; n++) { const much = lyingFor(data.treeSort[n]); if (much < 0.02) continue; const high = data.treeHigh[n] / 5, r = Math.min(7, high * 0.34) + 3, full = much * clamp(high / 14, 0.25, 1.4), x = SIDE / 2 + data.tree[n * 2] / 100 + wind.x * high * 0.25, z = SIDE / 2 + data.tree[n * 2 + 1] / 100 + wind.z * high * 0.25, from = Math.max(0, Math.floor((x - r) / cell)), to = Math.min(GRID - 1, Math.floor((x + r) / cell)); for (let c = from; c <= to; c++) for (let q = Math.max(0, Math.floor((z - r) / cell)); q <= Math.min(GRID - 1, Math.floor((z + r) / cell)); q++) { const d = Math.hypot((c + 0.5) * cell - x, (q + 0.5) * cell - z) / r; if (d < 1) sum[q * GRID + c] += full * (1 - d * d); } }
  one.fall = sum; const bytes = new Uint8Array(GRID * GRID); for (let k = 0; k < sum.length; k++) bytes[k] = 255 * Math.min(1, sum[k]); const map = new T.DataTexture(bytes, GRID, GRID, T.RedFormat); map.minFilter = map.magFilter = T.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true; return map;
}
export function leavesAt(x, z) { const one = squares.get(Math.floor(x / SIDE) + "_" + Math.floor(z / SIDE)); if (!one?.fall) return null; const c = clamp(Math.floor(((x - one.x) / SIDE) * GRID), 0, GRID - 1), r = clamp(Math.floor(((z - one.z) / SIDE) * GRID), 0, GRID - 1); return Math.min(1, one.fall[r * GRID + c]); }
export function setDay(date, blow) { today = date; day = dayOf(date); if (blow) Object.assign(wind, blow); lookOf.clear(); lies.clear(); for (const one of squares.values()) if (one.land) { dressTrees(one); one.land.own.uFall.value.dispose?.(); one.land.own.uFall.value = fallMap(one); } redraw(3); }
export const dayNow = () => day;

// ---------------------------------------------------------------- lamps. Only real ones, and windows stay dark at night, because nobody knows about those

const lampLook = (vertex, fragment) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms, vertexShader: "attribute vec3 aAt; varying vec2 vAt; uniform float uNight; void main() { vAt = position.xy; if (uNight < .02) { gl_Position = vec4(2., 2., 2., 1.); return; } " + vertex + " }", fragmentShader: "varying vec2 vAt; uniform float uNight; void main() { float d = max(0., 1. - length(vAt)); gl_FragColor = vec4(vec3(1., .72, .36) * " + fragment + " * uNight, 1.); }" });
const pool = lampLook("vec4 p = viewMatrix * vec4(aAt.x + position.x * 13., aAt.y + .3, aAt.z - position.y * 13., 1.); p.xyz *= .998; gl_Position = projectionMatrix * p;", "d * d * .42"), halo = lampLook("vec4 p = viewMatrix * vec4(aAt.x, aAt.y + 5.1, aAt.z, 1.); p.xy += position.xy * clamp(-p.z * .009, 1.1, 9.); gl_Position = projectionMatrix * p;", "(d * d * d * .9 + step(.86, d))"), sheet = new T.PlaneGeometry(2, 2);
function lampMeshes(one) { const n = one.data.lights; one.lamps = []; if (!n) return; const at = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const x = one.cx + one.data.light[k * 2] / 100, z = one.cz + one.data.light[k * 2 + 1] / 100; at.set([x, height(x, z), z], k * 3); } const shape = new T.InstancedBufferGeometry(); shape.setIndex(sheet.index.clone()); shape.setAttribute("position", sheet.attributes.position.clone()); shape.setAttribute("aAt", new T.InstancedBufferAttribute(at, 3)); shape.instanceCount = n; for (const look of [pool, halo]) { const mesh = new T.Mesh(shape, look); mesh.frustumCulled = false; mesh.layers.set(1); parts.glow.add(mesh); one.lamps.push(mesh); } }

// ---------------------------------------------------------------- what to load and what to forget

const workers = Array.from({ length: small ? 1 : 3 }, () => { const one = new Worker("mesher.js", { type: "module" }); one.busy = 0; one.onmessage = ({ data }) => { one.busy--; waiting.get(data.id)?.(data); waiting.delete(data.id); }; return one; }), waiting = new Map(); let asks = 0;
const shape = (address, kind) => new Promise((done, fail) => { const one = workers.reduce((a, b) => (b.busy < a.busy ? b : a)), id = ++asks; one.busy++; waiting.set(id, (data) => (data.error ? fail(new Error(data.error)) : done(data))); one.postMessage({ id, address: new URL(ROOT + address, location.href).href, kind }); });
const free = Array.from({ length: 78 }, (_, n) => n), REACH = small ? 750 : 1500, MOST = small ? 14 : 48, realOnes = new Set(index.real ?? []); let busy = 0;
export const slots = new Map(), loading = () => busy;
const away = (one) => Math.hypot(Math.max(0, Math.abs(eye.x - Math.sin(eye.turn) * eye.far * 0.2 - one.cx) - SIDE / 2), Math.max(0, Math.abs(eye.z - Math.cos(eye.turn) * eye.far * 0.2 - one.cz) - SIDE / 2), eye.far * (small ? 0.4 : 0.62));
const drop = (mesh) => { if (!mesh) return; mesh.parent?.remove(mesh); mesh.geometry.dispose(); if (mesh.material !== pool && mesh.material !== halo) { mesh.material.map && mesh.material.map !== farMap && mesh.material.map.dispose(); mesh.material.dispose(); mesh.customDepthMaterial?.dispose(); } };
async function wake(one) {
  one.state = "busy"; busy++;
  try {
    const [made, map, kind] = await Promise.all([shape("t/" + one.name + ".bin"), picture("g/" + one.name + ".webp"), picture("k/" + one.name + ".png", true)]);
    if (flat) { one.state = "far"; map.dispose(); kind.dispose(); return; } one.slot = free.shift(); slots.set(one.slot, one); one.data = made.square; if (photo) one.air = await airFor(one); one.land = landMesh(one.x, one.z, SIDE, NEAR_STEPS, map, kind, [one.x, one.z, SIDE, SIDE], (c, r) => one.data.ground[r * (NEAR_STEPS + 1) + c] / 20); lightAround(one); one.land.own.uFall.value = fallMap(one); parts.land.add(one.land); one.far.visible = false;
    one.house = houseMesh(one, { mesh: made.mesh, data: one.data }); if (one.house) parts.houses.add(one.house); const box = parts.farBoxes.get(one.name); if (box) box.visible = false; treeMeshes(one); lampMeshes(one); one.state = "near"; redraw(4);
    if (one.house) { one.house.own.uGrow.value = 1; }
    if (realOnes.has(one.name)) shape("r/" + one.name + ".bin", "real").then(({ mesh }) => { if (one.state !== "near") return; const better = houseMesh(one, { mesh, data: one.data }); if (!better) return; better.own.uGrow.value = 1; parts.houses.add(better); drop(one.house); one.house = better; remark(one); redraw(3); }).catch(console.error);
    remark(one);
  } catch (error) { console.error(error); one.state = "broken"; } finally { busy--; }
}
function sleep(one) { for (const mesh of [one.house, one.land, ...(one.trees ?? [])]) { mesh?.own?.uKind?.value !== nothing && mesh?.own?.uKind?.value?.dispose?.(); mesh?.own?.uFall?.value !== nothing && mesh?.own?.uFall?.value?.dispose?.(); drop(mesh); } for (const mesh of one.lamps ?? []) drop(mesh); free.push(one.slot); slots.delete(one.slot); Object.assign(one, { state: "far", data: null, house: null, land: null, trees: null, lamps: null, fall: null, slot: -1 }); one.air?.dispose(); one.air = null; one.far.visible = true; const box = parts.farBoxes.get(one.name); if (box) box.visible = true; redraw(3); }
// The simple map: everything that is drawn goes away, and nothing big is loaded any more.
export function setPlain(yes) { flat = yes; for (const name of ["houses", "land", "trees", "glow", "far"]) parts[name].visible = !yes; if (beyond) beyond.visible = !yes; if (yes) for (const one of [...squares.values()]) if (one.state === "near") sleep(one); stirred(); if (!yes) look(); redraw(4); }
export async function wakeFlat(one) { const got = await shape("t/" + one.name + ".bin", "flat"); if (!flat || one.state !== "far") return null; one.data = got.square; const { spot, house } = got.mesh; for (let k = 0; k < spot.length; k += 2) { spot[k] += one.cx; spot[k + 1] += one.cz; } if (marked?.name === one.name) mark(marked.name, marked.n); return { spot, year: Uint16Array.from(house, (n) => builtIn(one.data.year[n])) }; }
export const forgetFlat = (name) => { const one = squares.get(name); if (one?.state === "far") one.data = null; };
function look() {
  if (flat) return;
  const list = [...squares.values()].map((one) => [away(one), one]).sort((a, b) => a[0] - b[0]); let near = 0;
  for (const [far1, one] of list) { if (one.state === "near") { near++; if (far1 > REACH * 1.35 || near > MOST + 6) sleep(one); } else if (one.state === "far" && far1 < REACH && near < MOST && busy < (small ? 2 : 4)) { near++; wake(one); } }
}
setInterval(() => { if (document.visibilityState === "visible") look(); }, 180); onFrame(() => busy > 0);

// ---------------------------------------------------------------- the photo view: the same city, with the picture from above on the ground and the roofs

let photo = false; const airFor = (one) => picture("a/" + one.name + ".webp").catch(() => null);
const showAir = (one) => { for (const own of [one.house?.own, one.land?.own]) if (own) { own.uAir.value = one.air ?? nothing; own.uAirOn.value = one.air ? 1 : 0; } redraw(3); };
export const inPhoto = () => photo;
// The whole city from above, 8 metres a dot. 2D and 3D share it.
export async function wideAir() { if (!farAir.uAirOn.value) { const map = await picture("air.webp"); farAir.uAir.value = map; farAir.uAirAt.value.set(BOX[0], BOX[1], map.image.width * 8, map.image.height * 8); farAir.uAirOn.value = 1; } return { map: farAir.uAir.value, at: farAir.uAirAt.value }; }
export async function setPhoto(on) {
  photo = on; if (!on) { uniforms.uPhoto.value = 0; for (const one of slots.values()) if (one.air) { const old = one.air; one.air = null; showAir(one); old.dispose(); } return redraw(3); }
  await wideAir(); if (!photo) return;
  uniforms.uPhoto.value = past ? 0 : 1; redraw(3);
  await Promise.all([...slots.values()].map(async (one) => { if (one.air) return; const map = await airFor(one); if (!photo || one.state !== "near") return map?.dispose(); one.air = map; showAir(one); }));
}

// ---------------------------------------------------------------- streets in colours, one subject at a time

// A line in small steps, with a height for each: on a bridge along with the deck.
function dense(line, step) { const out = [line[0]]; for (let k = 0; k + 1 < line.length; k++) { const [a, b] = line[k], [c, d] = line[k + 1], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / step)); for (let q = 1; q <= n; q++) out.push([mix(a, c, q / n), mix(b, d, q / n)]); } return out; }
const heightsOf = (some) => (leveled && !flat ? leveled(some) : some.map(([x, z]) => floor(x, z)));
function stirred() { for (const [key, about] of [...asked1]) lines(key, ...about); for (const [key, about] of [...filledIn]) fill(key, ...about); if (paintedList) paintStreets(paintedList); }
const asked1 = new Map(); let paintedList = null, painted = null; const broad = { value: 6 };
export function paintStreets(list) {
  paintedList = list?.length ? list : null;
  if (painted) { parts.over.remove(painted); painted.geometry.dispose(); painted.material.dispose(); painted = null; } if (!list?.length) return redraw();
  let count = 0; for (const { line } of list) for (let k = 0; k + 1 < line.length; k++) count += Math.max(1, Math.ceil(Math.hypot(line[k + 1][0] - line[k][0], line[k + 1][1] - line[k][1]) / 18));
  const spots = new Float32Array(count * 12), side = new Float32Array(count * 8), tone = new Uint8Array(count * 12), order = new Uint32Array(count * 6); let q = 0;
  for (const { line, colour } of list) { const c = hex(colour), some = dense(line, 18), ys = heightsOf(some); for (let k = 0; k + 1 < some.length; k++, q++) { const [x, z] = some[k], [X, Z] = some[k + 1], size = Math.hypot(X - x, Z - z) || 1, sx = (Z - z) / size, sz = (x - X) / size, y = ys[k], Y = ys[k + 1]; spots.set([x, y, z, x, y, z, X, Y, Z, X, Y, Z], q * 12); side.set([-sx, -sz, sx, sz, -sx, -sz, sx, sz], q * 8); for (let e = 0; e < 4; e++) tone.set(c, q * 12 + e * 3); order.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6); } }
  const shape = new T.BufferGeometry(); shape.setAttribute("position", new T.BufferAttribute(spots, 3)); shape.setAttribute("aSide", new T.BufferAttribute(side, 2)); shape.setAttribute("aTone", new T.BufferAttribute(tone, 3, true)); shape.setIndex(new T.BufferAttribute(order, 1));
  painted = new T.Mesh(shape, new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uBroad: broad }, vertexShader: "attribute vec2 aSide; attribute vec3 aTone; uniform float uBroad; varying vec3 vTone; void main() { vTone = aTone; gl_Position = projectionMatrix * viewMatrix * vec4(position.x + aSide.x * uBroad * .5, position.y + .9 + uBroad * .03, position.z + aSide.y * uBroad * .5, 1.); }", fragmentShader: "varying vec3 vTone; void main() { gl_FragColor = vec4(vTone, .92); }" }));
  painted.frustumCulled = false; painted.layers.set(1); painted.renderOrder = 2; parts.over.add(painted); redraw(3);
}
onFrame(() => { broad.value = clamp(eye.far / 210, 4.5, 34); return false; });

// ---------------------------------------------------------------- what stands out, and lines over the city

let marked = null; const remark = (one) => { if (!one.house) return; const all = one.house.geometry.attributes.aMark, no = one.house.geometry.attributes.aNumber; for (let k = 0; k < all.count; k++) all.array[k] = marked && marked.name === one.name && no.array[k] === marked.n ? 1 : 0; all.needsUpdate = true; };
export function mark(name, n) { const before = marked; marked = name ? { name, n } : null; for (const key of new Set([before?.name, name])) { const one = squares.get(key); if (one) remark(one); } const here = flat && name ? squareOf(name) : null, d = here?.data; lines("marked", d ? [[...Array(d.ring[d.first[n] + 1] - d.ring[d.first[n]] + 1).keys()].map((k) => { const a = d.ring[d.first[n]], q = a + (k % (d.ring[d.first[n] + 1] - a)); return [here.cx + d.point[q * 2] / 100, here.cz + d.point[q * 2 + 1] / 100]; })] : null, "#ff5938", clamp(eye.far / 160, 1, 6), 1); redraw(); }
export const squareAt = (x, z) => squares.get(Math.floor(x / SIDE) + "_" + Math.floor(z / SIDE));
// A square by its name, as long as we have what stands on it.
export const squareNames = () => squares, squareOf = (name) => { const one = squares.get(name); return one?.data ? one : null; };
const drawn = new Map();
// Lines in metres: [[x, z], …]. They lie on the ground, always a bit above it.
export function lines(key, list, colour = "#ff4fa3", wide = 3, high = 0.6, flat = null) {
  if (list?.length) asked1.set(key, [list, colour, wide, high, flat]); else asked1.delete(key);
  const old = drawn.get(key); if (old) { parts.over.remove(old); old.geometry.dispose(); old.material.dispose(); drawn.delete(key); }
  if (list?.length) { const spots = []; for (const line of list) { const some = dense(line, 8), ys = flat === null ? heightsOf(some) : some.map(() => flat); for (let k = 0; k + 1 < some.length; k++) { const [a, b] = some[k], [c, d] = some[k + 1], size = Math.hypot(c - a, d - b); if (!size) continue; const u = ((d - b) / size) * wide * 0.5, v = ((a - c) / size) * wide * 0.5, y = ys[k] + high, Y = ys[k + 1] + high; spots.push(a - u, y, b - v, a + u, y, b + v, c + u, Y, d + v, a - u, y, b - v, c + u, Y, d + v, c - u, Y, d - v); } }
    const one = new T.BufferGeometry(); one.setAttribute("position", new T.Float32BufferAttribute(spots, 3)); const mesh = new T.Mesh(one, new T.MeshBasicMaterial({ color: colour, side: T.DoubleSide, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, depthWrite: false, fog: false })); mesh.layers.set(1); mesh.renderOrder = { "whole-edge": 2.42, whole: 2.44, tripedge: 2.5 }[key] ?? 3; parts.over.add(mesh); drawn.set(key, mesh); } redraw();
}
// A see-through colour over an area: [[ring, hole, ...], ...]. Water lies flat, other ground is followed in small squares. Nothing behind a building.
const filledIn = new Map(), spread = new Map();
export function fill(key, shapes, colour = "#2a2cff", level = false) {
  if (shapes?.length) filledIn.set(key, [shapes, colour, level]); else filledIn.delete(key); const old = spread.get(key); if (old) { parts.over.remove(old); old.geometry.dispose(); old.material.dispose(); spread.delete(key); } if (!shapes?.length) return redraw();
  const spots = [], inside = (ring, x, z) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) yes = !yes; } return yes; };
  for (const [ring, ...holes] of shapes) {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), a = Math.min(...xs), b = Math.min(...zs), c = Math.max(...xs), d = Math.max(...zs);
    let whole1 = 0; for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) whole1 += ring[j][0] * ring[k][1] - ring[k][0] * ring[j][1]; const wideWater = level && Math.abs(whole1) / 2 > 20000 && Math.abs(whole1) / 2 > 0.3 * (c - a) * (d - b); if (flat || level && !wideWater) { const all = [ring, ...holes].map((one) => one.map(([x, z]) => new T.Vector2(x, z))), points = all.flat(); let cut = []; try { cut = T.ShapeUtils.triangulateShape(all[0], all.slice(1)); } catch { continue; } const low = flat ? 0 : [...ring].map(([x, z]) => floor(x, z)).sort((p, q) => p - q)[Math.floor(ring.length / 8)] + 0.35; for (const three of cut) for (const n of three) spots.push(points[n].x, low, points[n].y); continue; }
    const s = Math.max(5, Math.sqrt(((c - a) * (d - b)) / (level ? 12000 : 3600))), high = new Map(), at = (i, j) => { const n = i + "_" + j; if (!high.has(n)) high.set(n, floor(a + i * s, b + j * s) + 0.5); return high.get(n); };
    for (let i = 0; a + i * s < c; i++) for (let j = 0; b + j * s < d; j++) { const x = a + (i + 0.5) * s, z = b + (j + 0.5) * s; if (!inside(ring, x, z) || holes.some((hole) => inside(hole, x, z))) continue; const [p, q, r, t] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => [a + u * s, at(u, v), b + v * s]); spots.push(...p, ...q, ...r, ...p, ...r, ...t); }
  }
  const one = new T.BufferGeometry(); one.setAttribute("position", new T.Float32BufferAttribute(spots, 3)); const mesh = new T.Mesh(one, new T.MeshBasicMaterial({ color: colour, side: T.DoubleSide, transparent: true, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, depthWrite: false, fog: false })); mesh.layers.set(1); mesh.renderOrder = 2.4; parts.over.add(mesh); spread.set(key, mesh); redraw();
}
// Water comes from a picture of small squares, so its banks have teeth. This takes the middle of every short step, and then leaves out the points that lie almost on a straight line.
export function straight(teeth, off = 1.8) {
  if (teeth.length < 9) return teeth; const ring = teeth.flatMap((p, k) => { const q = teeth[(k + 1) % teeth.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) < 14 ? [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]] : [p, q]; }), keep = new Uint8Array(ring.length), far1 = ring.reduce((best, p, k) => (Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]) > Math.hypot(ring[best][0] - ring[0][0], ring[best][1] - ring[0][1]) ? k : best), 0), todo = [[0, far1], [far1, ring.length]]; keep[0] = keep[far1] = 1;
  while (todo.length) { const [a, b] = todo.pop(), [ax, az] = ring[a], [bx, bz] = ring[b % ring.length], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1; let most = off, at = -1; for (let k = a + 1; k < b; k++) { const d = Math.abs((ring[k][0] - ax) * dz - (ring[k][1] - az) * dx) / l; if (d > most) { most = d; at = k; } } if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); } }
  const out = ring.filter((_, k) => keep[k]); return out.length > 3 ? out : ring;
}
export const circle = (x, z, r) => [Array.from({ length: 49 }, (_, k) => [x + Math.cos((k / 48) * 6.2832) * r, z + Math.sin((k / 48) * 6.2832) * r])];
const names = new Map(); export async function about(one) { if (!names.has(one.name)) names.set(one.name, need("i/" + one.name + ".json").then((r) => r.json())); return names.get(one.name); }
export { move };

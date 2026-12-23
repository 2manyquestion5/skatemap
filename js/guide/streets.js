// All streets in one drawing, on the graphics card. A street is as jagged as it is rough, it shakes near
// your pointer, it turns yellow once your ride has passed, and it lights up when a search reaches it.

const UNIT = 40075016.686;
const VERTEX = `#version 300 es
precision highp float;
in vec4 seg; in vec3 inf; in vec4 dyn; in vec2 arrive;
uniform mat4 M; uniform vec2 half_; uniform float zoomed, dpr, bumpy, kind, hovered, chosen, ride, extra;
out vec2 at; out float metres; out float reach; out vec2 ground; flat out vec4 a; flat out vec4 b;
void main() {
  float t = float(gl_VertexID & 1), side = float((gl_VertexID >> 1) * 2 - 1);
  vec4 A = M * vec4(seg.xy, 0., 1.), B = M * vec4(seg.zw, 0., 1.);
  vec2 d = (B.xy / B.w - A.xy / A.w) * half_; float len = length(d); d = len > .001 ? d / len : vec2(1., 0.);
  float on = ride >= dyn.w ? 1. : 0., fresh = on * exp(-max(0., ride - dyn.w) / 14.);
  float rough = mix(dyn.x, dyn.y, on * smoothstep(0., 6., ride - dyn.w));
  float w = kind > .5 ? extra : (.5 + inf.y * .5) * zoomed;
  if (kind < .5 && on > .5) w = clamp(w, 1.3, 2.4) + fresh;
  if (kind < .5 && (inf.z == hovered || inf.z == chosen)) w = clamp(w, 1.6, 2.4);
  w *= dpr; float amp = pow(rough / 10., 1.5) * 5. * bumpy * dpr;
  float wide = w + amp * 2.2 + 1.5, cap = w + 1.;
  vec4 P = mix(A, B, t);
  P.xy += (d * (t * 2. - 1.) * cap + vec2(-d.y, d.x) * side * wide) / half_ * P.w;
  gl_Position = P;
  float real = distance(seg.xy, seg.zw);
  at = vec2(t * len + (t * 2. - 1.) * cap, side * wide); metres = inf.x + real * (at.x / max(len, .01));
  reach = mix(arrive.x, arrive.y, t); ground = mix(seg.xy, seg.zw, t);
  a = vec4(w, amp, len, inf.z); b = vec4(dyn.z, on, fresh, rough);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; in float metres; in float reach; in vec2 ground; flat in vec4 a; flat in vec4 b;
uniform float quiet, time, stepped, wave, tail, waveFade, kind, grow, hovered, chosen, dpr; uniform vec3 paint;
out vec4 colour;
void main() {
  float s = metres * stepped, tri = abs(fract(s) * 2. - 1.) * 2. - 1.;
  bool picked = a.w == hovered || a.w == chosen;
  float off = a.y * tri * (kind > .5 || b.y > .5 || picked ? 1. : 0.);
  float past = max(0., max(-at.x, at.x - a.z)), d = length(vec2(past, at.y - off));
  float alpha = smoothstep(a.x + .8, a.x - .8, d);
  if (kind > .5) {
    if (metres > grow) discard;
    if (kind > 1.5 && kind < 2.5 && fract(metres * stepped * .5) > .55) discard;
    if (kind > 2.5) alpha *= .6 + .4 * sin(time * 4.);
    colour = vec4(paint, 1.) * alpha; return;
  }
  vec3 c = b.x < .5 ? vec3(.21, .235, .275) : b.x < 1.5 ? vec3(.27, .30, .355) : vec3(.37, .41, .48);
  float seen = max(quiet, b.y);
  c = mix(c, vec3(1., .77, .18), b.y); c = mix(c, vec3(1.), b.z * .3);
  if (wave >= 0. && reach < 1e8 && wave >= reach) { float front = exp(-(wave - reach) / tail); c = mix(c, mix(vec3(.17, .56, .60), vec3(.62, 1., .95), front), (.6 + .4 * front) * waveFade); seen = max(seen, waveFade * (.45 + .55 * front)); }
  if (picked) { c = vec3(1., .98, .92); seen = 1.; }
    colour = vec4(c, 1.) * alpha * seen;
}`;

export class Streets {
  id = "all-streets"; type = "custom"; renderingMode = "2d";
  ride = 0; wave = -1; tail = 1; waveFade = 1; grow = 1; time = 0; hovered = -1; chosen = -1; pointer = null;

  constructor(network, before, after, feltAt, sizeOf) {
    this.network = network;
    const [lng, lat] = network.info.middle, squeeze = Math.cos((lat * Math.PI) / 180);
    this.scale = UNIT * squeeze;
    this.origin = this.mercator([lng, lat]);
    const seg = [], inf = [], dyn = []; this.owner = []; this.parts = [];
    for (let i = 0; i < network.count; i++) {
      const line = network.line(i).map((p) => this.local(p)), size = sizeOf(i), sizes = line.slice(1).map((p, k) => Math.hypot(p[0] - line[k][0], p[1] - line[k][1])), whole = sizes.reduce((x, y) => x + y, 0) || 1;
      let sum = 0;
      for (let k = 1; k < line.length; k++) {
        seg.push(...line[k - 1], ...line[k]); inf.push(sum, size, i); this.owner.push(i); this.parts.push(sum / whole, (sum + sizes[k - 1]) / whole); sum += sizes[k - 1];
        dyn.push(before.value[i], feltAt.has(i) ? after.value[i] : before.value[i], before.state[i], feltAt.get(i) ?? 1e9);
      }
    }
    this.data = { seg: new Float32Array(seg), inf: new Float32Array(inf), dyn: new Float32Array(dyn), arrive: new Float32Array(this.owner.length * 2).fill(1e9) };
    this.extra = {};
  }
  mercator([lng, lat]) { return [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2]; }
  local(p) { const [x, y] = this.mercator(p); return [(x - this.origin[0]) * this.scale, (y - this.origin[1]) * this.scale]; }

  onAdd(map, gl) {
    this.map = map; this.gl = gl;
    const program = this.program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type); gl.shaderSource(shader, text); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    this.at = {}; for (let k = 0; k < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); k++) { const { name } = gl.getActiveUniform(program, k); this.at[name] = gl.getUniformLocation(program, name); }
    this.main = this.upload(this.data);
  }
  upload(data) {
    const { gl, program } = this, made = { vao: gl.createVertexArray(), buffers: {}, count: data.seg.length / 4 };
    gl.bindVertexArray(made.vao);
    for (const [name, size] of [["seg", 4], ["inf", 3], ["dyn", 4], ["arrive", 2]]) {
      const buffer = made.buffers[name] = gl.createBuffer(), where = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data[name], gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(where); gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(where, 1);
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return made;
  }
  // Extra lines on top: points are [place, metres from the start].
  put(name, lists, rough) {
    const { gl, extra } = this, old = extra[name];
    if (old) { Object.values(old.buffers).forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(old.vao); delete extra[name]; }
    const seg = [], inf = [], dyn = [];
    for (const points of lists) for (let k = 1; k < points.length; k++) { seg.push(...this.local(points[k - 1][0]), ...this.local(points[k][0])); inf.push(points[k - 1][1], 1, -5); dyn.push(rough?.[k] ?? 0, rough?.[k] ?? 0, 2, 1e9); }
    if (seg.length) { extra[name] = this.upload({ seg: new Float32Array(seg), inf: new Float32Array(inf), dyn: new Float32Array(dyn), arrive: new Float32Array(inf.length) }); extra[name].metres = lists[0].at(-1)[1]; }
    this.map.triggerRepaint();
  }
  // After a ride the same streets have other numbers.
  refresh(before, after, feltAt) {
    const { gl } = this, { dyn } = this.data;
    this.owner.forEach((i, k) => dyn.set([before.value[i], feltAt.has(i) ? after.value[i] : before.value[i], before.state[i], feltAt.get(i) ?? 1e9], k * 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.main.buffers.dyn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.map.triggerRepaint();
  }
  measured(line) { let sum = 0; return line.map((p, k) => { if (k) { const [a, b] = [this.local(line[k - 1]), this.local(p)]; sum += Math.hypot(a[0] - b[0], a[1] - b[1]); } return [p, sum]; }); }
  setRoute(points, rough) { this.put("route", points ? [points] : [], rough); }
  setGhost(line) { this.put("ghost", line ? [this.measured(line)] : []); }
  setNext(lines) { this.put("next", lines.map((line) => this.measured(line))); }
  setWave(best) {
    const { arrive } = this.data, { start, end } = this.network;
    this.owner.forEach((i, k) => { const a = best[start[i]], b = best[end[i]], [p, q] = [this.parts[k * 2], this.parts[k * 2 + 1]];
      if (a < 1e8 && b < 1e8) { arrive[k * 2] = a + (b - a) * p; arrive[k * 2 + 1] = a + (b - a) * q; } else arrive[k * 2] = arrive[k * 2 + 1] = 1e9; });
    const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.main.buffers.arrive); gl.bufferSubData(gl.ARRAY_BUFFER, 0, arrive); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  render(gl, given) {
    const m = given.length ? given : given.defaultProjectionData.mainMatrix, [ox, oy] = this.origin, s = 1 / this.scale, M = new Float32Array(16);
    for (let r = 0; r < 4; r++) { M[r] = m[r] * s; M[4 + r] = m[4 + r] * s; M[8 + r] = m[8 + r]; M[12 + r] = m[r] * ox + m[4 + r] * oy + m[12 + r]; }
    const { at, map } = this, zoom = map.getZoom(), dpr = gl.drawingBufferWidth / map.getCanvas().clientWidth, perMetre = 512 * 2 ** zoom * s;
    const set = (name, v) => gl.uniform1f(at[name], v);
    gl.useProgram(this.program); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    gl.uniformMatrix4fv(at.M, false, M); gl.uniform2f(at.half_, gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2);
    set("zoomed", Math.max(0.45, Math.min(3, 2 ** ((zoom - 14.6) * 0.8)))); set("dpr", dpr); set("bumpy", Math.max(0, Math.min(1, (zoom - 12.6) / 2.4)));
    set("stepped", 2 ** Math.round(Math.log2(perMetre / 13))); set("time", this.time % 1000); set("ride", this.ride); set("wave", this.wave); set("tail", this.tail); set("waveFade", this.waveFade);
    set("hovered", this.hovered); set("chosen", this.chosen); set("quiet", this.hidden ? 0 : Math.max(0.12, Math.min(0.8, (14.6 - zoom) * 0.7)));
    const draw = (what, kind, extra, grow, paint) => { if (!what) return; set("kind", kind); set("extra", extra); set("grow", grow); gl.uniform3f(at.paint, ...paint); gl.bindVertexArray(what.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, what.count); };
    draw(this.main, 0, 1, 1e9, [1, 1, 1]);
    const { route, ghost, next } = this.extra;
    draw(next, 3, 3, 1e9, [0.8, 0.65, 1]);
    draw(ghost, 2, 2.4, 1e9, [0.62, 0.8, 1]);
    if (route) { const grow = this.grow >= 1 ? 1e9 : route.metres * this.grow; draw(route, 1, 6.5, grow, [0.07, 0.08, 0.1]); draw(route, 1, 3.4, grow, [1, 0.97, 0.9]); }
    gl.bindVertexArray(null);
  }
}

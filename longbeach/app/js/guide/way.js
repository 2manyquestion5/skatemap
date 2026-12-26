// Stands in for js/guide/way.js of the phone app. The only difference: a spot that you moved counts at its new place (the key in nearSpots).
// From you to somewhere: planning, the heights along the way, and the search made visible.

import { network, planner, slopes, after, choices, centre, metresBetween, trafficOn, BUSY } from "./city.js";
import { firstPreferences } from "../preferences.js";
import { feel } from "../gear.js";
import * as you from "./you.js";
import * as known from "./spots.js";

// How close every street is to a good spot of the kinds you like: 1 is next to it, 0 is 90 metres away.
let nearFor = "", nearAt = null, middles = null;
const wide = 111320 * Math.cos((centre[1] * Math.PI) / 180);   // metres in one degree of longitude here
function nearSpots(likes) {
  const good = known.all().filter((one) => one.p > 0.5 && one.kind !== "smooth" && (!likes.length || one.kind === "own" || likes.includes(one.kind))), key = likes.join() + "/" + good.map((one) => one.id + one.at).join();
  if (key === nearFor) return nearAt;
  if (!middles) { middles = new Float64Array(network.count * 2); for (let i = 0; i < network.count; i++) { const line = network.line(i), [x, y] = line[line.length >> 1]; middles[i * 2] = x; middles[i * 2 + 1] = y; } }
  nearFor = key; nearAt = new Float32Array(network.count);
  for (const { at: [x, y] } of good) for (let i = 0; i < network.count; i++) { const dy = (middles[i * 2 + 1] - y) * 111320; if (dy > 90 || dy < -90) continue; const dx = (middles[i * 2] - x) * wide, far = Math.hypot(dx, dy); if (far < 90) nearAt[i] = Math.max(nearAt[i], 1 - far / 90); }
  return nearAt;
}
export function prefsOf({ wish, likes }, mode) {
  const base = firstPreferences(mode);
  return { ...base, sliders: { ...base.sliders, cars: -wish.cars, green: wish.green, light: wish.light }, ground: { ...base.ground, matters: wish.smooth }, detour: wish.detour, hills: { up: wish.up, down: wish.down, limit: wish.limit }, fresh: wish.fresh, near: wish.spots ? { much: (wish.spots / 10) * 1.4, at: nearSpots(likes) } : null };
}
const planWith = (profile, gear = you.gear()) => { const mode = you.GEAR_KINDS[gear.kind].mode; return { mode, prefs: prefsOf(profile, mode), roughness: after, gear, choices, felt: feel(gear) }; };
export const plan = (from, to, profile, gear) => planner.plan(from, to, planWith(profile, gear));

// ---------------------------------------------------------------- what changes the way?

// The part of two routes that is not the same street, from 0 to 1.
export function difference(a, b) {
  const on = new Map(); for (const { street, metres } of a.segments) on.set(street, metres);
  let same = 0; for (const { street, metres } of b.segments) same += Math.min(metres, on.get(street) ?? 0);
  return Math.max(0, 1 - same / Math.max(a.metres, b.metres, 1));
}
const pause = () => new Promise((done) => setTimeout(done));
export const stepsOf = (key) => { const [, low, high] = you.WISHES[key]; return Array.from({ length: 11 }, (_, n) => Math.round(low + ((high - low) * n) / 10)); };
// Every wish from least to most, the others as they are. Calls back after each wish; stop() ends it.
export async function whatIf(from, to, profile, yours, tell, stop) {
  for (const key of Object.keys(you.WISHES)) {
    const row = [];
    for (const v of stepsOf(key)) { const made = plan(from, to, { ...profile, wish: { ...profile.wish, [key]: v } }); row.push({ v, yours: made.yours ?? null, off: made.yours ? difference(yours, made.yours) : null }); await pause(); if (stop()) return; }
    tell(key, row);
  }
}
// The same question for many trips: only least against most.
export async function overTrips(from, goals, profile, tell, stop) {
  const sums = new Map(), add = (key, a, b) => { const one = sums.get(key) ?? { off: 0, changed: 0, trips: 0 }; if (a.yours && b.yours) { const off = difference(a.yours, b.yours); one.off += off; one.changed += off > 0.05; one.trips++; } sums.set(key, one); };
  const small = { ...you.gear(), wheel: 50, hardness: 101 }, big = { ...you.gear(), wheel: 80, hardness: 78 };
  for (let n = 0; n < goals.length; n++) {
    for (const [key, [, low, high]] of Object.entries(you.WISHES)) { const at = (v) => plan(from, goals[n], { ...profile, wish: { ...profile.wish, [key]: v } }); add(key, at(low), at(high)); await pause(); if (stop()) return; }
    if (you.mode() === "skate") add("wheels", plan(from, goals[n], profile, small), plan(from, goals[n], profile, big));
    tell(n + 1, [...sums].map(([key, one]) => ({ key, off: one.off / Math.max(1, one.trips), changed: one.changed, trips: one.trips })).sort((a, b) => b.off - a.off));
  }
}

export function trackOf(route) {
  const points = [], rough = []; let sum = 0, k = 0, edge = route.segments[0]?.metres ?? 0;
  route.line.forEach((at, n) => {
    if (n) sum += metresBetween(route.line[n - 1], at);
    while (k < route.segments.length - 1 && sum > edge + 0.5) edge += route.segments[++k].metres;
    points.push([at, sum]); rough.push(route.segments[k].rough);
  });
  // The height every five metres. Where it is not known the line goes straight on.
  // Two pieces can disagree where they meet (a bridge, a wall), so only the change within a piece counts.
  const raw = []; let done = 0, n = 0, piece = -1, was = 0, level = null, seen = 0;
  for (let m = 0; m <= sum; m += 5) {
    while (n < route.segments.length - 1 && m > done + route.segments[n].metres) done += route.segments[n++].metres;
    const step = route.steps[n], one = slopes[step.street], part = step.from + (step.to - step.from) * Math.min(1, (m - done) / (route.segments[n].metres || 1));
    if (!one || one.r) { raw.push(level); piece = -1; continue; }
    const x = part * (one.z.length - 1), q = Math.min(one.z.length - 2, Math.floor(x)); const z = (one.z[q] + (one.z[q + 1] - one.z[q]) * (x - q)) / 100;
    if (piece !== n) { piece = n; const z0 = one.z[Math.round(step.from * (one.z.length - 1))] / 100; was = level === null ? z : z0; level ??= z; }
    level += z - was; was = z; seen++; raw.push(level);
  }
  const known = raw.map((z, q) => [z, q]).filter(([z]) => z !== null);
  const filled = raw.map((z, q) => {
    if (z !== null || !known.length) return z ?? 0;
    const b = known.findIndex(([, p]) => p > q); if (b < 0) return known.at(-1)[0]; if (!b) return known[0][0];
    const [[z0, q0], [z1, q1]] = [known[b - 1], known[b]]; return z0 + ((z1 - z0) * (q - q0)) / (q1 - q0);
  });
  const heights = filled.map((_, q) => { const near = filled.slice(Math.max(0, q - 2), q + 3); return near.reduce((x, y) => x + y, 0) / near.length; });
  let climb = 0, low = heights[0], high = low;   // small wobbles do not count
  for (const z of heights) { if (z > high) high = z; if (high - z > 0.4) { if (high - low > 0.4) climb += high - low; low = high = z; } if (z < low) low = high = z; }
  if (high - low > 0.4) climb += high - low;
  return { points, rough, metres: sum, segments: route.segments, heights, climb: seen > raw.length * 0.7 ? climb : null };
}
export function along(track, metres) {
  const { points } = track; let k = points.findIndex(([, m]) => m >= metres); if (k < 1) k = metres > 0 ? points.length - 1 : 1;
  const [a, m0] = points[k - 1], [b, m1] = points[k], part = Math.max(0, Math.min(1, (metres - m0) / (m1 - m0 || 1)));
  let sum = 0, street = track.segments.at(-1).street; for (const one of track.segments) { sum += one.metres; if (sum >= metres) { street = one.street; break; } }
  return { at: [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part], turn: (Math.atan2((b[0] - a[0]) * 0.6, b[1] - a[1]) * 180) / Math.PI, street };
}
export const topOf = ({ heights }) => { let top = 0; for (let k = 2; k < heights.length; k++) top = Math.max(top, Math.abs(heights[k] - heights[k - 2]) * 10); return top; };
export function flood(start, end, profile, strength, limit = Infinity) {
  const { count, nodeCount, length } = network, best = new Float64Array(nodeCount).fill(Infinity), cameBy = new Int32Array(nodeCount).fill(-1), plan = planWith(profile), done = new Uint8Array(nodeCount), order = [], known = new Map();
  const near = (i) => i === start.street || i === end?.street || [network.start[i], network.end[i]].some((node) => [start, end].some((one) => one && metresBetween(one.point, [network.lng[node], network.lat[node]]) <= 150));
  const cost = (i, forward) => { const key = i * 2 + forward; let v = known.get(key); if (v === undefined) { const seen = planner.weigh(i, !!forward, plan, strength); v = !seen ? Infinity : seen.why ? (near(i) ? seen.factor * 6 : Infinity) : seen.factor; known.set(key, v); } return v; };
  const avoid = Math.max(0, -(plan.prefs.sliders.crossings ?? 0) / 10) * 120 * strength;
  const crossing = (node, i) => (!avoid || planner.busyAt[node] < BUSY || trafficOn(network, i) >= BUSY ? 0 : avoid * (network.crossing[node] === 1 ? 0.5 : 1));
  const heap = [], push = (node, v) => { let k = heap.length; heap.push([v, node]); while (k) { const up = (k - 1) >> 1; if (heap[up][0] <= v) break; heap[k] = heap[up]; k = up; } heap[k] = [v, node]; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let k = 0; for (;;) { let d = 2 * k + 1; if (d >= heap.length) break; if (d + 1 < heap.length && heap[d + 1][0] < heap[d][0]) d++; if (heap[d][0] >= last[0]) break; heap[k] = heap[d]; k = d; } heap[k] = last; } return top; };
  const reach = (node, v, i) => { if (v < best[node]) { best[node] = v; cameBy[node] = i; push(node, v); } };
  const s = start.street;
  reach(network.end[s], (1 - start.along) * length[s] * Math.min(99, cost(s, 1)), -2); reach(network.start[s], start.along * length[s] * Math.min(99, cost(s, 0)), -2);
  let stop = limit;
  const goal = end && [network.start[end.street], network.end[end.street]];
  while (heap.length) {
    const [v, node] = pop();
    if (v > stop) break;
    if (done[node]) continue;
    done[node] = 1; order.push(node);
    if (goal?.includes(node) && stop === limit) stop = v + 120;
    for (let k = network.first[node]; k < network.first[node + 1]; k++) {
      const i = network.streetsAt[k], forward = network.start[i] === node ? 1 : 0, to = forward ? network.end[i] : network.start[i];
      if (done[to]) continue;
      const factor = cost(i, forward);
      if (factor < Infinity) reach(to, v + length[i] * factor + crossing(node, i), i);
    }
  }
  return { best, cameBy, order, reached: stop };
}


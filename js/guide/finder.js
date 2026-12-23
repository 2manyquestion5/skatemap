
// Slopes in the planner, and finding hills. The app's own planner stays as it is; this one adds to it.

import { Planner, placesOn, trafficOn, cut, BUSY } from "../routes.js";
import { metresBetween } from "../network.js";
import { LOOSE } from "../roughness.js";

export const STEEP = 128;                      // the reason "too steep", next to the app's own reasons
export const ANY = 15;                         // steeper was never measured

export class HillPlanner extends Planner {
  constructor(network, slopes) {
    super(network);
    const n = network.count;
    this.up = new Float32Array(n); this.down = new Float32Array(n); this.steep = new Float32Array(n);   // from start to end
    for (const [key, one] of Object.entries(slopes)) {
      const i = +key, { z } = one, step = network.length[i] / (z.length - 1); let up = 0, down = 0;
      for (let k = 1; k < z.length; k++) { const a = Math.max(0, k - 2), b = Math.min(z.length - 1, k + 1), g = (z[b] - z[a]) / ((b - a) * step); if (g > 1) up += Math.min(1, g / 5); if (g < -1) down += Math.min(1, -g / 5); }
      this.up[i] = up / (z.length - 1); this.down[i] = down / (z.length - 1); this.steep[i] = Math.abs(one.g);
    }
  }
  // How much you like the slope of a street in one direction: below 0 is not.
  mood(i, forward, { prefs: { hills } }) {
    if (!hills) return 0;
    const [up, down] = forward ? [this.up[i], this.down[i]] : [this.down[i], this.up[i]];
    return ((hills.up / 10) * up + (hills.down / 10) * down) * 2;
  }
  weigh(i, forward, plan, strength) {
    const best = super.weigh(i, forward, plan, strength), { hills } = plan.prefs;
    if (!best || plan.plain || !hills) return best;
    best.factor *= Math.exp(-this.mood(i, forward, plan) * strength);
    if (hills.limit < ANY && this.steep[i] > hills.limit) best.why |= STEEP;
    return best;
  }
  whatBlocks(from, to, plan) {
    const found = super.whatBlocks(from, to, plan), { prefs } = plan;
    if (prefs.hills?.limit < ANY && this.search(from, to, { ...plan, prefs: { ...prefs, hills: { ...prefs.hills, limit: ANY } } }, 0)) found.push("steep");
    return found;
  }
}

// ---------------------------------------------------------------- hills to roll down

// The longest way down in a row of heights; a bump of 15 cm does not end it.
function descent(h) {
  let peak = 0, low = 0, best = [0, 0, 0];
  for (let k = 1; k < h.length; k++) {
    if (h[k] > h[peak] || h[k] > h[low] + 0.15) { peak = low = k; continue; }
    if (h[k] < h[low]) low = k;
    if (h[peak] - h[k] > best[2]) best = [peak, k, h[peak] - h[k]];
  }
  return best;
}
const turnOf = ([a, b], [c, d]) => Math.atan2((c - a) * 0.6, d - b);
const lineOf = (network, { i, forward }) => (forward ? network.line(i) : [...network.line(i)].reverse());

export function findHills(network, slopes, roughness) {
  const usable = (i, forward) => slopes[i] && !slopes[i].r && network.kind(i) !== "steps" && !LOOSE.has(roughness.paving(i)) && trafficOn(network, i) < BUSY && roughness.value[i] <= 5.6 && placesOn(network, i, "skate", forward).length > 0;
  const heights = ({ i, forward }) => { const z = slopes[i].z.map((cm) => cm / 100); return forward ? z : z.reverse(); };
  // All pieces behind each other, a height every metre, without a jump where two pieces meet.
  const profile = (run) => {
    const all = []; let shift = 0;
    for (const one of run) {
      const z = heights(one), metres = Math.max(1, Math.round(network.length[one.i])); if (all.length) shift = all.at(-1) - z[0];
      for (let m = all.length ? 1 : 0; m <= metres; m++) { const x = (m / metres) * (z.length - 1), k = Math.min(z.length - 2, Math.floor(x)); all.push(shift + z[k] + (z[k + 1] - z[k]) * (x - k)); }
    }
    return all;
  };
  const fall = (one) => { const z = heights(one); return (z[0] - z.at(-1)) / network.length[one.i]; };
  // The piece that goes on from a corner, down or up, as straight as it can.
  const further = (run, down) => {
    const edge = down ? run.at(-1) : run[0], line = lineOf(network, edge), node = down === edge.forward ? network.end[edge.i] : network.start[edge.i];
    const mine = down ? turnOf(line.at(-2), line.at(-1)) : turnOf(line[0], line[1]);
    let best = null, most = 0.012;
    for (let k = network.first[node]; k < network.first[node + 1]; k++) {
      const i = network.streetsAt[k], forward = (network.start[i] === node) === down, one = { i, forward };
      if (run.some((other) => other.i === i) || !usable(i, forward)) continue;
      const other = lineOf(network, one), turn = down ? turnOf(other[0], other[1]) : turnOf(other.at(-2), other.at(-1));
      if (Math.cos(turn - mine) < 0.6) continue;
      const g = fall(one); if (g > most) { most = g; best = one; }
    }
    return best;
  };
  const found = [];
  for (const key of Object.keys(slopes)) for (const forward of [true, false]) {
    const i = +key; if (Math.abs(slopes[i].g) < 2 || !usable(i, forward)) continue;
    let run = [{ i, forward }], h = profile(run), [p, q, drop] = descent(h);
    if (drop < 0.4) continue;
    while (run.length < 8 && q >= h.length - 3) { const more = further(run, true); if (!more) break; run = [...run, more]; h = profile(run); [p, q, drop] = descent(h); }
    while (run.length < 14 && p <= 2) { const more = further(run, false); if (!more) break; run = [more, ...run]; h = profile(run); [p, q, drop] = descent(h); }
    while (q - p > 25 && h[p] - h[p + 12] < 0.12) p += 4;                 // no flat start or end
    while (q - p > 25 && h[q - 12] - h[q] < 0.12) q -= 4;
    drop = h[p] - h[q]; const metres = q - p;
    if (drop < 1 || metres < 25 || drop / metres < 0.015) continue;
    let top = 0; for (let k = p; k + 10 <= q; k++) top = Math.max(top, (h[k] - h[k + 10]) * 10);
    if (top > ANY) continue;
    const line = run.flatMap((one, k) => lineOf(network, one).slice(k ? 1 : 0)), part = cut(line, p / (h.length - 1), q / (h.length - 1));
    const whole = run.reduce((s, one) => s + network.length[one.i], 0), rough = run.reduce((s, one) => s + roughness.value[one.i] * network.length[one.i], 0) / whole;
    const longest = [...run].sort((a, b) => network.length[b.i] - network.length[a.i]);
    found.push({ kind: "hill", line: part, at: part[part.length >> 1], start: part[0], end: part.at(-1), heights: h.slice(p, q + 1), drop, metres, top, rough, streets: run.map((one) => one.i),
      name: longest.map((one) => network.name(one.i)).find(Boolean) ?? null, paving: roughness.paving(longest[0].i), score: drop * Math.sqrt((drop / metres) * 100) * (1 - rough / 12) * (longest.some((one) => network.name(one.i)) ? 1 : 0.35) });   // no name is often a garage or a private path
  }
  const kept = [];
  for (const one of found.sort((a, b) => b.score - a.score)) if (!kept.some((other) => one.streets.some((i) => other.streets.includes(i)) || metresBetween(one.at, other.at) < 60)) kept.push(one);
  return kept;
}

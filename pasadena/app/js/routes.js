// From A to B, by your preferences. Everything happens on this device.
//
// Every street gets a factor: 1 is a plain street, 2 means "I would go twice as far to avoid
// this", 0.5 means "I would gladly go a bit further for this". The best route is the one with the
// lowest sum of length times factor.
//
// A street with a sidewalk, a bike lane and a road is three places in one. A skateboard can use
// any of them, so each place gets its own factor and the best one counts.

import { MAY, metresBetween } from "./network.js";
import { feel } from "./gear.js";
import { LOOSE, groundOf } from "./roughness.js";
import { MODES } from "./preferences.js";

// How much traffic a kind of road usually has, from 0 to 1.
const TRAFFIC = { primary: 1, secondary: 0.9, tertiary: 0.65, unclassified: 0.45, road: 0.45, residential: 0.35,
  busway: 0.8, service: 0.2, living_street: 0.15, track: 0.1 };
export const BUSY = 0.6;
export const PLACES = ["road", "bike lane", "bike path", "sidewalk", "footpath", "steps"];
const [ROAD, LANE, BIKE_PATH, SIDEWALK, FOOTPATH, STEPS] = PLACES.keys();
const NEAR_ENDS = 150;           // metres around start and end where a "never" becomes "rather not"
const CROSSING_METRES = 120;     // how far you go around one busy crossing at the strongest setting
const REASONS = { cars: 1, busy: 2, dark: 4, unpaved: 8, steps: 16, rough: 32, marked: 64 };

export function trafficOn(network, i) {
  const usual = TRAFFIC[network.kind(i)];
  if (usual === undefined) return 0;
  const speed = network.speed[i];
  if (speed >= 70) return 1;
  if (speed >= 50) return Math.min(1, usual + 0.1);
  if (speed && speed <= 20) return Math.min(usual, 0.2);
  return usual;
}

export function mayUse(network, i) {
  // With a bike or a board you can always get off and walk.
  return (network.may[i] & (MAY.walk | MAY.bike | MAY.bikeBack)) !== 0;
}

// The places on a street that this way of travelling may use: [place, walking with it?]
export function placesOn(network, i, mode, forward) {
  const kind = network.kind(i), may = network.may[i];
  const walk = (may & MAY.walk) !== 0;
  const ride = (may & (forward ? MAY.bike : MAY.bikeBack)) !== 0;
  if (kind === "steps") return walk ? [[STEPS, true]] : [];
  if (TRAFFIC[kind] === undefined) {
    const place = kind === "cycleway" ? BIKE_PATH : FOOTPATH;
    if (mode === "bike") return ride ? [[place, false]] : walk ? [[place, true]] : [];
    return walk || mode === "skate" ? [[place, false]] : [];
  }
  const sidewalk = network.fact("sidewalk", i), lane = network.fact("bike_lane", i);
  const hasSidewalk = walk && (sidewalk === "one" || sidewalk === "both");
  const onRoad = lane !== null && lane !== "none" ? LANE : ROAD;
  if (mode === "walk") return walk ? [[hasSidewalk ? SIDEWALK : ROAD, false]] : [];
  if (mode === "bike") return ride ? [[onRoad, false]] : walk ? [[hasSidewalk ? SIDEWALK : ROAD, true]] : [];
  const found = [];
  if (may & (MAY.bike | MAY.bikeBack)) found.push([onRoad, false]);
  if (hasSidewalk) found.push([SIDEWALK, false]);
  return found.length ? found : walk ? [[ROAD, false]] : [];
}

const LANE_CALMS = { lane: 0.7, shared: 0.85, track: 0.4, bike_street: 0.6 };

// What you would notice in one place on one street.
function conditions(network, roughness, i, place, felt) {
  let traffic = trafficOn(network, i);
  if (place === LANE) traffic *= LANE_CALMS[network.fact("bike_lane", i)] ?? 1;
  const onSidewalk = place === SIDEWALK;
  if (onSidewalk) traffic *= 0.25;
  const rough = onSidewalk ? roughness.sidewalk[i] : roughness.value[i];
  const lit = network.fact("lit", i);
  return {
    traffic, rough: Math.min(10, rough * felt), light: lit === "yes" ? 1 : lit === "no" ? 0 : 0.5, dark: lit === "no",
    green: network.green[i], unpaved: !onSidewalk && LOOSE.has(roughness.paving(i)),
    guess: onSidewalk ? true : roughness.state[i] <= 1,
  };
}

function feeling(place, seen, prefs, strength) {
  const slider = (id) => (prefs.sliders[id] ?? 0) / 10;
  const like = slider("cars") * seen.traffic * 2
    + slider("sidewalk") * (place === SIDEWALK || place === FOOTPATH ? 0.8 : 0)
    + slider("bikeway") * (place === BIKE_PATH || place === LANE ? 0.8 : 0)
    + slider("road") * (place === ROAD ? 0.8 : 0)
    + slider("light") * seen.light * 0.8
    + slider("green") * seen.green * 0.8
    - (prefs.ground.matters / 10) * Math.min(1, Math.abs(seen.rough - prefs.ground.target) / 5) * 1.8;
  return Math.exp(-like * strength);
}

function forbidden(place, seen, prefs, mode) {
  const { never } = prefs;
  const amongCars = (place === ROAD || place === LANE) && mode !== "walk";
  let why = 0;
  if (never.cars && amongCars) why |= REASONS.cars;
  if (never.busy && amongCars && seen.traffic >= BUSY) why |= REASONS.busy;
  if (never.dark && seen.dark) why |= REASONS.dark;
  if (never.unpaved && seen.unpaved) why |= REASONS.unpaved;
  if (never.steps && place === STEPS) why |= REASONS.steps;
  if (prefs.limit < 10 && seen.rough > prefs.limit) why |= REASONS.rough;
  return why;
}

// ---------------------------------------------------------------- the planner

export class Planner {
  constructor(network) {
    this.network = network;
    this.main = {};
    // The busiest road at every junction, to know which crossings are busy ones.
    this.busyAt = new Float32Array(network.nodeCount);
    for (let i = 0; i < network.count; i++) {
      const traffic = trafficOn(network, i);
      for (const node of [network.start[i], network.end[i]]) this.busyAt[node] = Math.max(this.busyAt[node], traffic);
    }
  }

  // The nearest street you can start or end on.
  snap(point, mode) {
    const usable = (i) => placesOn(this.network, i, mode, true).length > 0 || placesOn(this.network, i, mode, false).length > 0;
    this.main[mode] ??= this.network.mainPart(usable);
    return this.network.nearest(point, 500, (i) => this.main[mode][i] === 1 && this.network.kind(i) !== "steps");
  }

  // One street in one direction: { factor, place, push, why, seen }; why says what forbids it.
  weigh(i, forward, plan, strength) {
    const { mode, prefs, roughness, felt, choices } = plan;
    let best = null;
    for (const [place, push] of placesOn(this.network, i, mode, forward)) {
      const seen = conditions(this.network, roughness, i, place, felt);
      const why = plan.plain ? 0 : forbidden(place, seen, prefs, mode);
      let factor = plan.plain ? 1 : feeling(place, seen, prefs, strength);
      // Getting off to walk counts for the time it costs, so by bike the plain route is the fastest one.
      if (push && mode !== "walk") factor *= MODES[mode].speed / MODES.walk.speed;
      if (!best || (!why && best.why) || (!why === !best.why && factor < best.factor)) {
        best = { factor, place, push, why, seen };
      }
    }
    if (!best) return null;
    const choice = plan.plain ? undefined : choices.get(i);
    if (choice === "prefer") best.factor *= 0.5;
    if (choice === "avoid") best.factor *= 4;
    if (choice === "never") best.why |= REASONS.marked;
    return best;
  }

  search(from, to, plan, strength) {
    const { network } = this;
    const close = (point, node) => metresBetween(point, [network.lng[node], network.lat[node]]) <= NEAR_ENDS;
    const nearEnds = (i) => i === from.street || i === to.street
      || [network.start[i], network.end[i]].some((node) => close(from.point, node) || close(to.point, node));
    const weights = new Map();
    const cost = (i, forward) => {
      const key = i * 2 + (forward ? 1 : 0);
      let value = weights.get(key);
      if (value === undefined) {
        const seen = this.weigh(i, forward, plan, strength);
        value = !seen ? Infinity : seen.why ? (nearEnds(i) ? seen.factor * 6 : Infinity) : seen.factor;
        weights.set(key, value);
      }
      return value;
    };
    // Zero metres of a forbidden street cost nothing, not "zero times infinity".
    const price = (metres, factor) => (metres > 0 ? metres * factor : 0);
    const avoidCrossing = plan.plain ? 0 : Math.max(0, -(plan.prefs.sliders.crossings ?? 0) / 10) * CROSSING_METRES * strength;
    const crossing = (node, street) => {
      if (!avoidCrossing || this.busyAt[node] < BUSY || trafficOn(network, street) >= BUSY) return 0;
      return avoidCrossing * (network.crossing[node] === 1 ? 0.5 : 1);
    };

    const best = new Float64Array(network.nodeCount).fill(Infinity);
    const cameBy = new Int32Array(network.nodeCount).fill(-1);
    const done = new Uint8Array(network.nodeCount);
    const heap = new Heap();
    const reach = (node, value, street) => {
      if (value < best[node]) { best[node] = value; cameBy[node] = street; heap.push(node, value); }
    };
    const s = from.street, t = to.street;
    let finish = { cost: Infinity };
    if (s === t) {                               // start and end on the same street
      const forward = to.along >= from.along;
      const value = price(Math.abs(to.along - from.along) * network.length[s], cost(s, forward));
      if (value < Infinity) finish = { cost: value, direct: forward };
    }
    reach(network.end[s], price((1 - from.along) * network.length[s], cost(s, true)), -2);
    reach(network.start[s], price(from.along * network.length[s], cost(s, false)), -2);
    const last = [[network.start[t], price(to.along * network.length[t], cost(t, true)), true],
      [network.end[t], price((1 - to.along) * network.length[t], cost(t, false)), false]];

    while (heap.size) {
      const [node, value] = heap.pop();
      if (value >= finish.cost) break;
      if (done[node]) continue;
      done[node] = 1;
      for (const [end, more, forward] of last) {
        if (node === end && value + more < finish.cost) finish = { cost: value + more, node, forward };
      }
      for (let k = network.first[node]; k < network.first[node + 1]; k++) {
        const i = network.streetsAt[k];
        const forward = network.start[i] === node;
        const next = forward ? network.end[i] : network.start[i];
        if (done[next]) continue;
        const factor = cost(i, forward);
        if (factor === Infinity) continue;
        reach(next, value + network.length[i] * factor + crossing(node, i), i);
      }
    }
    if (finish.cost === Infinity) return null;
    if (finish.direct !== undefined) return [{ street: s, forward: finish.direct, from: from.along, to: to.along }];
    const steps = [{ street: t, forward: finish.forward, from: finish.forward ? 0 : 1, to: to.along }];
    let node = finish.node;
    while (cameBy[node] !== -2) {
      const i = cameBy[node], forward = network.end[i] === node;
      steps.push({ street: i, forward, from: forward ? 0 : 1, to: forward ? 1 : 0 });
      node = forward ? network.start[i] : network.end[i];
    }
    const forward = network.end[s] === node;
    steps.push({ street: s, forward, from: from.along, to: forward ? 1 : 0 });
    return steps.reverse().filter((step) => step.from !== step.to);
  }

  // The whole answer: the shortest route, your route, and what stands in the way when there is none.
  plan(from, to, { mode, prefs, roughness, gear, choices }) {
    const plan = { mode, prefs, roughness, choices, felt: feel(gear) };
    const plain = this.search(from, to, { ...plan, plain: true }, 1);
    if (!plain) return { problem: "These two places are not connected for this way of travelling." };
    const shortest = this.describe(plain, plan);
    const longest = shortest.metres * (1 + prefs.detour / 100) + 1;
    // The detour is a promise: when your wishes lead too far around, they count less, step by step.
    let kept = null;
    for (const strength of [1, 0.7, 0.45, 0.25, 0.1, 0]) {
      const steps = this.search(from, to, plan, strength);
      if (!steps) return { shortest, blockedBy: this.whatBlocks(from, to, plan) };
      kept = { shortest, yours: this.describe(steps, plan), strength };
      if (kept.yours.metres <= longest) return kept;
    }
    return { ...kept, tooLong: true };           // only a "never" can still make it this long
  }

  // Which single "never" would open a route when you let it go?
  whatBlocks(from, to, plan) {
    const found = [];
    const attempt = (id, changed) => { if (this.search(from, to, { ...plan, ...changed }, 0)) found.push(id); };
    const { prefs } = plan;
    for (const id of Object.keys(prefs.never).filter((one) => prefs.never[one])) {
      attempt(id, { prefs: { ...prefs, never: { ...prefs.never, [id]: false } } });
    }
    if (prefs.limit < 10) attempt("rough", { prefs: { ...prefs, limit: 10 } });
    if ([...plan.choices.values()].includes("never")) attempt("marked", { choices: new Map() });
    return found;
  }

  // What a route is like: its line, length, time, and how much of it is what.
  describe(steps, plan) {
    const { network } = this;
    const route = { steps, line: [], metres: 0, seconds: 0, among: {}, cars: 0, rough: 0, lit: 0, green: 0,
      guess: 0, crossings: 0, parts: [], segments: [] };
    let before = null;
    for (const { street, forward, from, to } of steps) {
      const metres = Math.abs(to - from) * network.length[street];
      const { place, push, seen } = this.weigh(street, forward, plan, 1);
      const where = PLACES[place], onFoot = push && plan.mode !== "walk";
      route.metres += metres;
      route.seconds += metres / (push ? MODES.walk.speed : MODES[plan.mode].speed);
      route.among[where] = (route.among[where] ?? 0) + metres;
      route.cars += metres * seen.traffic;
      route.rough += metres * seen.rough;
      route.green += metres * seen.green;
      if (seen.light === 1) route.lit += metres;
      if (seen.guess) route.guess += metres;
      const node = forward ? network.start[street] : network.end[street];
      if (before !== null && this.busyAt[node] >= BUSY && trafficOn(network, street) < BUSY && trafficOn(network, before) < BUSY) {
        route.crossings++;
      }
      before = street;
      const piece = cut(network.line(street), from, to);
      route.line.push(...(route.line.length ? piece.slice(1) : piece));
      const paving = where === "sidewalk" ? network.fact("sidewalk_paving", street) ?? "tiles" : plan.roughness.paving(street);
      route.segments.push({ street, metres, place: where, onFoot, rough: seen.rough, traffic: seen.traffic, green: seen.green,
        dark: seen.dark, ground: groundOf(paving) });
      const name = network.name(street), last = route.parts.at(-1);
      if (last && last.name === name && last.place === where && last.onFoot === onFoot) last.metres += metres;
      else route.parts.push({ name, place: where, onFoot, metres });
    }
    for (const id of ["cars", "rough", "green"]) route[id] /= route.metres || 1;
    return route;
  }
}

// The part of a line between two places along it (0 to 1), in the direction from -> to.
export function cut(line, from, to) {
  if (from > to) return cut(line, to, from).reverse();
  if (from === 0 && to === 1) return line.slice();
  const sizes = line.slice(1).map((point, k) => metresBetween(line[k], point));
  const whole = sizes.reduce((sum, size) => sum + size, 0);
  const at = (part) => {
    let left = part * whole, k = 0;
    while (k < sizes.length - 1 && left > sizes[k]) left -= sizes[k++];
    const share = sizes[k] ? Math.min(1, left / sizes[k]) : 0;
    return { k, point: [0, 1].map((axis) => line[k][axis] + share * (line[k + 1][axis] - line[k][axis])) };
  };
  const a = at(from), b = at(to);
  return [a.point, ...line.slice(a.k + 1, b.k + 1), b.point];
}

export const distance = (metres) => (metres >= 1000 ? (metres / 1000).toFixed(1) + " km" : Math.max(10, Math.round(metres / 10) * 10) + " m");

// Why your route differs from the shortest one, in words, the largest difference first.
export function reasons(yours, shortest) {
  const found = [];
  const say = (size, text) => { if (size >= 0.08) found.push([size, text]); };
  const share = (route, places) => places.reduce((sum, place) => sum + (route.among[place] ?? 0), 0);
  const cars = shortest.cars - yours.cars;
  say(Math.abs(cars) * 1.5, cars > 0 ? "Calmer, with less traffic beside you" : "Closer to traffic");
  const rough = shortest.rough - yours.rough;
  say(Math.abs(rough) / 5, (rough > 0 ? "Smoother: roughness " : "Rougher: roughness ") + yours.rough.toFixed(1)
    + " instead of " + shortest.rough.toFixed(1) + " (out of 10)");
  for (const [places, text] of [[["road"], "on the road"], [["bike path", "bike lane"], "on bike paths and lanes"],
    [["sidewalk", "footpath"], "on sidewalks and footpaths"], [["steps"], "on steps"]]) {
    const more = share(yours, places) - share(shortest, places);
    say(Math.abs(more) / shortest.metres, distance(Math.abs(more)) + (more > 0 ? " more " : " less ") + text);
  }
  const lit = yours.lit / yours.metres - shortest.lit / shortest.metres;
  say(Math.abs(lit), lit > 0 ? "More of it is lit" : "Less of it is lit");
  const green = yours.green - shortest.green;
  say(Math.abs(green), green > 0 ? "Greener" : "Less green");
  const crossings = shortest.crossings - yours.crossings, n = Math.abs(crossings);
  say(n * 0.12, n + (crossings > 0 ? " fewer busy crossing" : " more busy crossing") + (n === 1 ? "" : "s"));
  return found.sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, text]) => text);
}

export const sameRoute = (a, b) => a.steps.length === b.steps.length
  && a.steps.every((step, k) => step.street === b.steps[k].street);

// A queue that always gives the lowest value first.
class Heap {
  constructor() { this.items = []; this.values = []; }
  get size() { return this.items.length; }
  push(item, value) {
    let k = this.items.length;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if (this.values[up] <= value) break;
      this.items[k] = this.items[up];
      this.values[k] = this.values[up];
      k = up;
    }
    this.items[k] = item;
    this.values[k] = value;
  }
  pop() {
    const top = [this.items[0], this.values[0]];
    const item = this.items.pop(), value = this.values.pop(), n = this.items.length;
    if (n) {
      let k = 0;
      for (;;) {
        let down = 2 * k + 1;
        if (down >= n) break;
        if (down + 1 < n && this.values[down + 1] < this.values[down]) down++;
        if (this.values[down] >= value) break;
        this.items[k] = this.items[down];
        this.values[k] = this.values[down];
        k = down;
      }
      this.items[k] = item;
      this.values[k] = value;
    }
    return top;
  }
}

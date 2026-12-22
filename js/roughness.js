// How rough is every street, from 0 (glass) to 10 (cobbles you cannot ride)?
//
// Four states, from best to worst:
//   measured    you rode here and the phone felt it
//   reported    a mapper wrote down how smooth it is
//   predicted   nobody did, but similar streets are known
//   unknown     not even the paving is known
//
// Predicting works in steps. For every paving we begin with an assumption, then let the known
// streets with that paving pull it to their average, then the known streets with that paving and
// the same use (road, bike path, footpath). An assumption counts as a few streets, so one odd
// street changes little and fifty streets change nearly everything.

import { feel } from "./gear.js";
import { metresBetween } from "./network.js";

const ASSUMED = {
  asphalt: 2.5, concrete: 2.5, rubber: 2, sealed: 2.5, concrete_slabs: 4, paved: 4, tiles: 5, blocks: 5,
  concrete_blocks: 5, decorative: 5, bricks: 6, grass_pavers: 8.5, cobbles: 8.5, rough_cobbles: 9.5,
  wood: 5, metal: 5, compacted: 6, fine_gravel: 7, gravel: 9, dirt: 8, sand: 10, grass: 9,
  woodchips: 9.5, unpaved: 8,
};
const REPORTED = { excellent: 1, good: 2.5, intermediate: 5, bad: 7, very_bad: 8.5, horrible: 9.5, very_horrible: 10, impassable: 10 };
const NOBODY_KNOWS = 5;
const ASSUMPTION_COUNTS_AS = 4;  // streets
const PAVING_COUNTS_AS = 6;      // streets, against the group of paving and use

export const STATES = ["unknown", "predicted", "reported", "measured"];

export const LOOSE = new Set(["compacted", "fine_gravel", "gravel", "dirt", "sand", "grass", "woodchips", "unpaved"]);

// The four kinds of ground the app draws and colours.
export const GROUNDS = ["smooth", "bricks", "loose", "unknown"];
const EVEN = new Set(["asphalt", "concrete", "concrete_slabs", "rubber", "sealed"]);
export const groundOf = (paving) => (!paving || paving === "paved" ? "unknown" : LOOSE.has(paving) ? "loose" : EVEN.has(paving) ? "smooth" : "bricks");

export function useOf(kind) {
  if (kind === "cycleway") return "bike path";
  if (["footway", "pedestrian", "path", "steps", "bridleway"].includes(kind)) return "footpath";
  return "road";
}

// ---------------------------------------------------------------- your rides

const WHOLE_SCALE = 1.6;       // from m/s2 to the scale of 0 to 10; a first guess, see gearFactors
const USUAL_SPEED = 3;         // m/s
const NEAR_STREET = 15;        // metres
const LONGEST_STEP = 12;       // seconds; longer without a point and the screen was off or GPS was lost
const FASTEST = 15;            // m/s; faster is GPS jumping back to where you are

// The shake of every ride, per street: Map(street -> [{ gear, raw }]), one entry per ride.
export function matchRides(network, rides, gears) {
  const found = new Map();
  for (const ride of rides) {
    const gear = gears.find((one) => one.id === ride.gear);
    const here = new Map();
    for (let i = 1; i < ride.points.length; i++) {
      const [a, b] = [ride.points[i - 1], ride.points[i]];
      if (b.shake === null || b.shake === undefined) continue;
      const metres = metresBetween([a.lng, a.lat], [b.lng, b.lat]);
      const seconds = (b.time - a.time) / 1000;
      if (metres > 100 || seconds <= 0 || seconds > LONGEST_STEP || metres / seconds > FASTEST) continue;
      const near = network.nearest([(a.lng + b.lng) / 2, (a.lat + b.lat) / 2], NEAR_STREET);
      if (!near) continue;
      const speed = Math.max(1, Math.min(12, metres / seconds));
      const raw = (b.shake * WHOLE_SCALE) / (feel(gear) * (speed / USUAL_SPEED) ** 0.7);
      if (!here.has(near.street)) here.set(near.street, []);
      here.get(near.street).push(raw);
    }
    for (const [street, values] of here) {
      if (!found.has(street)) found.set(street, []);
      found.get(street).push({ gear: ride.gear ?? null, raw: values.reduce((sum, v) => sum + v, 0) / values.length });
    }
  }
  return found;
}

// How far off our assumption about each piece of gear is. It compares your shake with what mappers
// reported for the same streets, and with your other gear there. Few streets: little correction.
export function gearFactors(network, matched) {
  const logs = new Map();
  for (const [street, passes] of matched) {
    const word = network.fact("smoothness", street);
    for (const { gear, raw } of passes) {
      const others = passes.filter((pass) => pass.gear !== gear);
      const expected = word ? REPORTED[word]
        : others.length ? others.reduce((sum, pass) => sum + pass.raw, 0) / others.length : null;
      if (expected === null || raw < 0.05) continue;
      if (!logs.has(gear)) logs.set(gear, new Map());
      logs.get(gear).set(network.way[street], Math.log(expected / raw));   // each street once
    }
  }
  return new Map([...logs].map(([gear, perWay]) => {
    const sum = [...perWay.values()].reduce((total, value) => total + value, 0);
    return [gear, { factor: Math.exp(sum / (perWay.size + 5)), streets: perWay.size }];
  }));
}

// ---------------------------------------------------------------- groups of similar streets

// Known: list of { way, paving, use, value }. Returns a function that predicts from paving and use.
export function learnGroups(known) {
  // First one value per way: ten pieces of one long road prove as much as one.
  const ways = new Map();
  for (const { way, paving, use, value } of known) {
    if (!paving) continue;
    const key = way + "|" + paving + "|" + use;
    if (!ways.has(key)) ways.set(key, { paving, use, values: [] });
    ways.get(key).values.push(value);
  }
  const sums = new Map();
  const add = (key, value) => {
    const group = sums.get(key) ?? { sum: 0, n: 0 };
    group.sum += value;
    group.n++;
    sums.set(key, group);
  };
  for (const { paving, use, values } of ways.values()) {
    const value = values.reduce((sum, v) => sum + v, 0) / values.length;
    add(paving, value);
    add(paving + "|" + use, value);
  }
  return (paving, use) => {
    const all = sums.get(paving) ?? { sum: 0, n: 0 };
    const byPaving = (ASSUMED[paving] * ASSUMPTION_COUNTS_AS + all.sum) / (ASSUMPTION_COUNTS_AS + all.n);
    const same = sums.get(paving + "|" + use) ?? { sum: 0, n: 0 };
    return { value: (byPaving * PAVING_COUNTS_AS + same.sum) / (PAVING_COUNTS_AS + same.n),
      similar: same.n || all.n, sameUse: same.n > 0 };
  };
}

// ---------------------------------------------------------------- all streets

// corrections: Map(street -> paving) from "this is wrong".
export function estimate(network, rides, gears, corrections = new Map()) {
  const matched = matchRides(network, rides, gears);
  const factors = gearFactors(network, matched);
  const paving = (i) => corrections.get(i) ?? network.fact("paving", i);
  const reported = (i) => {
    const word = corrections.has(i) ? null : network.fact("smoothness", i);
    return word ? REPORTED[word] : null;
  };
  const measured = new Map([...matched].map(([street, passes]) => [street, {
    n: passes.length,
    mean: passes.reduce((sum, { gear, raw }) => sum + Math.min(10, raw * (factors.get(gear)?.factor ?? 1)), 0) / passes.length,
  }]));

  const known = [];
  for (let i = 0; i < network.count; i++) {
    const value = measured.get(i)?.mean ?? reported(i);
    if (value !== null && value !== undefined) {
      known.push({ way: network.way[i], paving: paving(i), use: useOf(network.kind(i)), value });
    }
  }
  const predict = learnGroups(known);

  const result = {
    value: new Float32Array(network.count), state: new Uint8Array(network.count),
    similar: new Uint16Array(network.count), rides: new Uint16Array(network.count),
    sidewalk: new Float32Array(network.count), sidewalkKnown: new Uint8Array(network.count),
    factors, predict, paving,
  };
  for (let i = 0; i < network.count; i++) {
    const ground = paving(i);
    const group = ground ? predict(ground, useOf(network.kind(i))) : { value: NOBODY_KNOWS, similar: 0 };
    const said = reported(i);
    let value = said ?? group.value;
    let state = said !== null ? 2 : ground ? 1 : 0;
    const own = measured.get(i);
    if (own) {
      // What was known before counts as one ride, so your own rides soon outweigh it.
      value = (value + own.mean * own.n) / (1 + own.n);
      state = 3;
      result.rides[i] = own.n;
    }
    result.value[i] = value;
    result.state[i] = state;
    result.similar[i] = Math.min(65535, group.similar);
    const walk = network.fact("sidewalk_paving", i);
    result.sidewalk[i] = predict(walk ?? "tiles", "footpath").value;
    result.sidewalkKnown[i] = walk ? 1 : 0;
  }
  return result;
}

// How good are the predictions? Hide a fifth of the reported streets, predict them from the rest,
// and do that five times. Returns the average mistake, also for guessing the same for every street.
export function testPredictions(network) {
  const known = [];
  for (let i = 0; i < network.count; i++) {
    const word = network.fact("smoothness", i), paving = network.fact("paving", i);
    if (word && paving) known.push({ way: network.way[i], paving, use: useOf(network.kind(i)), value: REPORTED[word] });
  }
  let mistake = 0, simple = 0, assumed = 0;
  for (let fold = 0; fold < 5; fold++) {
    const rest = known.filter((street) => street.way % 5 !== fold);
    const predict = learnGroups(rest);
    const average = rest.reduce((sum, street) => sum + street.value, 0) / rest.length;
    for (const street of known.filter((one) => one.way % 5 === fold)) {
      mistake += Math.abs(predict(street.paving, street.use).value - street.value);
      assumed += Math.abs(ASSUMED[street.paving] - street.value);
      simple += Math.abs(average - street.value);
    }
  }
  return { streets: known.length, predicted: mistake / known.length, assumedOnly: assumed / known.length, sameForAll: simple / known.length };
}

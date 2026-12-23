// Places to hang out, and what you need there: a seat, a roof, a toilet, water, something to eat.

import { town, parks, hang, metresBetween, network, trafficOn } from "./city.js";
import * as known from "./spots.js";
import * as facts from "./facts.js";

export const THINGS = { toilet: ["Toilet", "Toilets"], water: ["Drinking water", "Water"], table: ["Picnic table", "Tables"], seat: ["Bench", "Benches"], hangplace: ["Hangout", "Hangouts"], game: ["Table tennis", "Games"], book: ["Free book case", "Books"], inside: ["Library", "Inside"], repair: ["Bike repair point", "Repair"] };
const OWN = { Toilet: "toilet", "Water tap": "water", "Place to sit": "seat", "Dry place": "hangplace" };
export const things = hang.things.map((one) => ({ ...one, k: one.k === "bench" ? "seat" : one.k }));
for (const one of things) if (one.k === "table" || one.k === "hangplace") one.main = true;
export const nameOf = (one) => one.t?.name ?? THINGS[one.k][0];
export const free = (one) => one.k !== "toilet" || (facts.added(one.o).who ?? { customers: "Customers" }[one.t.access]) !== "Customers";
const fromYou = () => known.own.filter((one) => OWN[one.what]).map((one) => ({ k: OWN[one.what], o: one.id, at: one.at, t: { name: one.name }, mine: one }));
export const list = (kind) => [...fromYou(), ...things].filter((one) => one.k === kind && !facts.isGone(one.o));

const grid = new Map(), cell = ([x, y]) => Math.floor(x / 0.0015) + "/" + Math.floor(y / 0.0009), put = (what, at) => { const key = what + "/" + cell(at); grid.set(key, [...(grid.get(key) ?? []), at]); };
for (const one of things) if (one.k === "seat" || one.k === "table") put("seat", one.at);
function seats(at) { let n = 0; for (const dx of [-0.0015, 0, 0.0015]) for (const dy of [-0.0009, 0, 0.0009]) for (const p of grid.get("seat/" + cell([at[0] + dx, at[1] + dy])) ?? []) if (metresBetween(p, at) < 35) n++; return n; }
const nearest = (all, at) => { let best = null, least = Infinity; for (const one of all) { if (Math.abs(one.at[1] - at[1]) > 0.012) continue; const far = metresBetween(one.at, at); if (far < least) { least = far; best = one; } } return best ? { one: best, far: Math.round(least) } : null; };

// What is around a place. Distances are in a straight line.
export function needs(at) {
  const dry = known.all().filter((one) => one.kind === "cover").concat(things.filter((one) => one.k === "hangplace"));
  return { seats: seats(at), dry: nearest(dry, at), toilet: nearest(list("toilet").filter(free), at), water: nearest(list("water"), at), food: nearest(town.places.filter((one) => one.k === "eat"), at) };
}
let made = null;
export const forget = () => { made = null; };
// The best places: every table, hangout, group of benches and good roof, scored by what is around.
export function hangouts() {
  if (made) return made;
  const roofs = known.all().filter((one) => one.kind === "cover" && one.ring && one.m < 1500), benches = things.filter((one) => one.k === "seat" && seats(one.at) >= 3), all = [];
  const green = (at) => parks.find((one) => one.k === "park" && metresBetween(one.at, at) < Math.max(40, Math.sqrt(one.m) * 0.6));
  for (const [kind, one] of [...things.filter((t) => t.main).map((t) => [t.k, t]), ...roofs.map((t) => ["roof", t]), ...benches.map((t) => ["benches", t])]) {
    const at = one.at, has = needs(at), park = green(at), street = network.nearest(at, 25), cars = street ? trafficOn(network, street.street) : 0, close = (what, most) => (what ? Math.max(0, 1 - what.far / most) : 0);
    if (!has.seats && kind === "roof") continue;
    const score = Math.min(1, has.seats / 4) * 1.2 + (kind === "table" ? 0.5 : 0) + (kind === "hangplace" ? 1 : 0) + close(has.dry, 120) + close(has.toilet, 500) * 1.2 + close(has.water, 500) * 1.2 + close(has.food, 300) * 0.8 + (park ? 0.8 : 0) - cars * 1.5;
    all.push({ k: "hangout", o: "hangout/" + one.at.join(), at, t: {}, has, score, park, name: park?.n ?? known.nameNear(at), what: kind === "table" ? "Picnic table" : kind === "hangplace" ? "Made for hanging out" : kind === "roof" ? "Under a roof" : has.seats + " benches" });
  }
  made = []; for (const one of all.sort((a, b) => b.score - a.score)) if (!made.some((other) => metresBetween(other.at, one.at) < 90)) made.push(one);
  return made;
}

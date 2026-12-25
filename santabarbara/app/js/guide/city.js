// Stands in for js/guide/city.js of the phone app, which also draws the phone's map. Here only the city itself is needed: its streets,
// slopes and planner, and what is yours: your garage, your rides and what you marked. Everything of yours stays in this browser.
// The planner class is copied from there; tests/same_planner.py checks that both still give the same way.
import { Network, metresBetween } from "../network.js";
import { estimate, matchRides } from "../roughness.js";
import { trafficOn, BUSY, PLACES } from "../routes.js";
import { MODES } from "../preferences.js";
import { MAY } from "../network.js";
import { FIRST_GEAR, GEAR_KINDS } from "../gear.js";
import * as store from "../store.js";
import { HillPlanner } from "./finder.js";
import { CITY } from "../../../world.js";

const get = (name) => fetch("packs/" + CITY + "/pack/" + name + ".json").then((r) => { if (!r.ok) throw new Error(name + " is not there"); return r.json(); });
export const [info, raw, slopes, spots, town, covers, stairs, parks, hang] = await Promise.all([...["pack", "network", "slopes", "spots", "town", "covers", "stairs", "parks", "hang"].map(get), store.ready()]);
const half = (list) => list.sort((a, b) => a - b)[list.length >> 1];
export const centre = town.places.length ? [0, 1].map((axis) => half(town.places.map((one) => one.at[axis]))) : info.middle;
class GuidePlanner extends HillPlanner {
  weigh(i, forward, plan, strength) {
    const best = super.weigh(i, forward, plan, strength), { near, fresh } = plan.prefs;
    if (!best || plan.plain) return best;
    if (near) best.factor *= Math.exp(-near.much * near.at[i] * strength);
    if (fresh && felt.has(i)) best.factor *= Math.exp((fresh / 10) * 1.5 * strength);
    return best;
  }
}
// What only the atlas knows. With shade at 0 the answer is exactly the phone's answer.
export const extra = { shade: 0, under: null };
// A street, lane or bike path that wheels may only take the other way. On a sidewalk or a footpath the direction does not matter.
const BY_FOOT = new Set(["footway", "path", "steps", "pedestrian", "bridleway", "track"]);
export const against = (net, i, forward) => { const may = net.may[i], [mine, other] = forward ? [MAY.bike, MAY.bikeBack] : [MAY.bikeBack, MAY.bike]; return !BY_FOOT.has(net.kind(i)) && !(may & mine) && !!(may & other); };
class AtlasPlanner extends GuidePlanner {
  weigh(i, forward, plan, strength) {
    const skate = plan.mode === "skate" && against(this.network, i, forward);
    // Asked as a bike would, the planner leaves the sidewalk, or walking. On a sidewalk a board still rolls; beside a street without one you carry it.
    const best = super.weigh(i, forward, skate ? { ...plan, mode: "bike" } : plan, strength); if (!best) return best;
    if (skate) { const onWalk = PLACES[best.place] === "sidewalk"; best.factor *= MODES.walk.speed / MODES.bike.speed; if (onWalk) best.push = false; else best.factor *= MODES.skate.speed / MODES.walk.speed; }
    if (plan.plain) return best;
    if (extra.shade && extra.under) best.factor *= Math.exp(-(extra.shade / 10) * 1.6 * Math.min(1, extra.under[i] / 60) * strength);
    return best;
  }
}
export const network = new Network(raw, info), planner = new AtlasPlanner(network, slopes);
export const gears = store.read("gears", []).filter((one) => GEAR_KINDS[one?.kind]).map((one) => { const { mode, label, ...specs } = GEAR_KINDS[one.kind]; return { ...specs, ...one }; });
if (!gears.length) gears.push(...structuredClone(FIRST_GEAR));
export const choices = new Map(), corrections = new Map(), felt = new Map(), after = {}, [west, south, east, north] = info.box;
for (const mark of await store.all("choices")) { const street = network.nearest([mark.lng, mark.lat], 20)?.street; if (street === undefined) continue; if (mark.choice) choices.set(street, mark.choice); if (mark.paving) corrections.set(street, mark.paving); }
export const rides = (await store.all("rides")).filter((ride) => ride.points?.length > 1).sort((a, b) => a.started - b.started);
const here = () => rides.filter(({ points: [p] }) => p.lng > west && p.lng < east && p.lat > south && p.lat < north);
export function learn() { const mine = here(); Object.assign(after, estimate(network, mine, gears, corrections)); felt.clear(); for (const [street, passes] of matchRides(network, mine, gears)) felt.set(street, passes); }
learn();
// The phone app draws its reports on its own map through these two. Here main.js says what to do with them.
export const point = (coordinates, properties = {}) => ({ type: "Feature", properties, geometry: { type: "Point", coordinates } });
export const drawn = (id, features) => extra.drawn?.(id, features);
export { metresBetween, trafficOn, BUSY };

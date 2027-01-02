// Stands in for js/guide/city.js of the phone app, which also draws the phone's map. Here only the city itself is needed: its streets,
// slopes and planner, and what is yours: your garage, your rides and what you marked. Everything of yours stays in this browser.
// The planner class is copied from there; tests/same_planner.py checks that both still give the same way.
import { Network, metresBetween } from "../network.js";
import { estimate, matchRides, groundOf } from "../roughness.js";
import { trafficOn, BUSY, PLACES, placesOn } from "../routes.js";
import { MODES } from "../preferences.js";
import { MAY } from "../network.js";
import { FIRST_GEAR, GEAR_KINDS, NO_WHEELS, feel, fromBefore, gearOf } from "../gear.js";
import * as store from "../store.js";
import { HillPlanner } from "./finder.js";
import { CITY, index } from "../../../world.js";
import { asFixed, everywhere } from "../../../ridedata.js";

const get = (name) => fetch("packs/" + CITY + "/pack/" + name + ".json").then((r) => { if (!r.ok) throw new Error(name + " is not there"); return r.json(); });
export const [info, raw, slopes, spots, town, covers, stairs, parks, hang] = await Promise.all([...["pack", "network", "slopes", "spots", "town", "covers", "stairs", "parks", "hang"].map(get), store.ready()]);
const half = (list) => list.sort((a, b) => a - b)[list.length >> 1];
export const centre = town.places.length ? [0, 1].map((axis) => half(town.places.map((one) => one.at[axis]))) : info.middle;
class GuidePlanner extends HillPlanner {
  weigh(i, forward, plan, strength) {
    const best = super.weigh(i, forward, plan, strength), { near, fresh } = plan.prefs;
    if (!best || plan.plain) return best;
    if (near) best.factor *= Math.exp(-near.much * near.at[i] * strength);
    if (fresh && been.has(i)) best.factor *= Math.exp((fresh / 10) * 1.5 * strength);
    return best;
  }
}
// What only the atlas knows. With shade at 0 the answer is exactly the phone's answer.
export const extra = { shade: 0, under: null }, US = index.country === "us";
// A street, lane or bike path that wheels may only take the other way. On a sidewalk or a footpath the direction does not matter.
const BY_FOOT = new Set(["footway", "path", "steps", "pedestrian", "bridleway", "track"]);
export const against = (net, i, forward) => { const may = net.may[i], [mine, other] = forward ? [MAY.bike, MAY.bikeBack] : [MAY.bikeBack, MAY.bike]; return !BY_FOOT.has(net.kind(i)) && !(may & mine) && !!(may & other); };
const TOO_ROUGH = 32;      // what js/routes.js calls "rough" in its reasons
const MAYBE_LOOSE = new Set(["path", "track", "bridleway"]);
// What a sidewalk is made of when nobody wrote it down: in the Netherlands tiles, in California concrete.
export const SIDEWALK = US ? "concrete" : "tiles";
// A highway is not a way to go, for nobody, also not where the map says that bikes may use it: 18 pieces in Long Beach.
// Without this a board could always go there, because the planner of the phone app takes a motorway for a footpath.
const isHighway = (net, i) => /^motorway/.test(net.kind(i));
class AtlasPlanner extends GuidePlanner {
  snap(point, mode) { const net = this.network; this.main[mode] ??= net.mainPart((i) => !isHighway(net, i) && (placesOn(net, i, mode, true).length > 0 || placesOn(net, i, mode, false).length > 0)); return super.snap(point, mode); }
  weigh(i, forward, plan, strength) {
    if (isHighway(this.network, i)) return null;
    const skate = plan.mode === "skate" && against(this.network, i, forward);
    // Asked as a bike would, the planner leaves the sidewalk, or walking. On a sidewalk a board still rolls; beside a street without one you carry it.
    const best = super.weigh(i, forward, skate ? { ...plan, mode: "bike" } : plan, strength); if (!best) return best;
    if (skate) { const onWalk = PLACES[best.place] === "sidewalk"; best.factor *= MODES.walk.speed / MODES.bike.speed; if (onWalk) best.push = false; else best.factor *= MODES.skate.speed / MODES.walk.speed; }
    if (plan.plain) return best;
    // "Too rough" closes a street only when somebody knows what it is made of. A guess makes it less liked, not closed.
    if (best.why === TOO_ROUGH && (PLACES[best.place] === "sidewalk" ? !plan.roughness.sidewalkKnown[i] : plan.roughness.state[i] === 0)) { best.why = 0; best.factor *= 1.3; }
    // A path or track of which nobody wrote down the paving may well be loose. With "never unpaved" that is not forbidden, because we do not know, but rather not.
    if (plan.prefs.never.unpaved && MAYBE_LOOSE.has(this.network.kind(i)) && plan.roughness.state[i] === 0) best.factor *= 1.5;
    if (extra.shade && extra.under) best.factor *= Math.exp(-(extra.shade / 10) * 1.6 * Math.min(1, extra.under[i] / 60) * strength);
    return best;
  }
  // Also how much of a route nobody described: there the ground is a guess.
  describe(steps, plan) {
    const route = super.describe(steps, plan), { roughness } = plan; route.open = route.worn = 0;
    for (const one of route.segments) { const walk = one.place === "sidewalk"; one.open = walk ? !roughness.sidewalkKnown[one.street] : roughness.state[one.street] === 0; if (one.open) route.open += one.metres; if (!walk && roughness.worn?.[one.street]) route.worn += one.metres; if (walk && one.open) one.ground = groundOf(SIDEWALK); }
    return route;
  }
}
// Where stairs lead and what helps to get up and down (make/leads.py). A city that has no such file goes without.
export const leads = await get("leads").catch(() => ({}));
export const network = new Network(raw, info), planner = new AtlasPlanner(network, slopes);
// Your garage has its own place. The older skate app kept it under "gears"; that is copied once, and stays as it was. "before" is for atlas-you.js, which makes the ways.
const POCKETS = /^((front|back) (left|right) pocket|jacket|bag|hand|on the board)$/;
function takeOver() {
  const old = store.read("gears", []).filter((one) => GEAR_KINDS[one?.kind]), used = old.length || store.read("profiles", null) || store.read("profile", null) || store.read("using", null), carried = store.read("carried", null);
  const phone = carried === "mounted" ? "on the board" : POCKETS.test(carried ?? "") ? carried : undefined;
  return { gears: structuredClone(old.length ? old : FIRST_GEAR).map((one) => ({ ...fromBefore(one), ...(phone ? { phone } : {}) })), riding: store.read("using", {})[store.read("mode", "skate")] ?? null, ways: {}, ...(used ? { before: { profiles: store.read("profiles", null), profile: store.read("profile", null) } } : {}) };
}
export const garage = structuredClone(store.read("atlas-garage", null)) ?? takeOver();
// A kind that this version does not know is put aside and saved again, never thrown away.
garage.others = [...(garage.others ?? []), ...garage.gears].filter((one) => !GEAR_KINDS[one?.kind]); garage.gears = [...garage.gears, ...(garage.others ?? [])].filter((one) => GEAR_KINDS[one?.kind]).map(fromBefore); garage.ways ??= {};
if (!garage.gears.length) garage.gears = structuredClone(FIRST_GEAR).map(fromBefore);
export const gears = garage.gears;
// felt: streets that shook your wheels. been: streets where you went, also on foot.
export const choices = new Map(), corrections = new Map(), felt = new Map(), been = new Set(), after = {}, [west, south, east, north] = info.box;
// What you marked is kept as a place, because a new map can number its streets differently. The same way of writing as the phone app, with the reason beside it,
// and which piece it was: two pieces can lie on top of each other.
const marks = await store.all("choices"), streetOf = (mark) => (mark.piece ? network.nearest([mark.lng, mark.lat], 20, (i) => network.way[i] === mark.piece[0] && Math.abs(network.length[i] - mark.piece[1]) < 0.5) : null)?.street ?? network.nearest([mark.lng, mark.lat], 20)?.street; export const whys = new Map(), pieceAt = streetOf;
function applyMarks() { choices.clear(); corrections.clear(); whys.clear(); for (const mark of marks) { const street = streetOf(mark); if (street === undefined) continue; if (mark.choice) { choices.set(street, mark.choice); if (mark.why) whys.set(street, mark.why); } if (mark.paving) corrections.set(street, mark.paving); } }
applyMarks();
// list: [[street, { choice, why, paving }], ...]. Gives back the same list with what it was, to undo it.
export async function markStreets(list) {
  const was = list.map(([street]) => [street, { choice: choices.get(street) ?? null, why: whys.get(street) ?? null, paving: corrections.get(street) ?? null }]), old = new Map(marks.map((mark) => [streetOf(mark), mark]));
  await Promise.all(list.map(async ([street, change]) => {
    const line = network.line(street), a = line[(line.length - 1) >> 1], b = line[line.length >> 1], had = old.get(street), mark = { id: had?.id ?? crypto.randomUUID(), lng: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2, choice: had?.choice ?? null, paving: had?.paving ?? null, piece: [network.way[street], Math.round(network.length[street] * 100) / 100], ...change };
    if (had) marks.splice(marks.indexOf(had), 1); if (mark.choice || mark.paving) marks.push(mark); if (mark.choice || mark.paving) await store.save("choices", mark); else if (had) await store.remove("choices", had.id);
  })); applyMarks(); return was;
}
export const rides = (await store.all("rides")).filter((ride) => ride.points?.length > 1).sort((a, b) => a.started - b.started);
const here = () => rides.filter(({ points: [p] }) => p.lng > west && p.lng < east && p.lat > south && p.lat < north);
// Long Beach gave its streets a score from 0 to 100 for cracks and wear, Los Angeles a word (Good, Fair, Poor). For cars: so it moves our guess a bit, and never what somebody measured or wrote down.
const worn = CITY === "long-beach" || CITY === "downtown-la" ? await get("condition").catch(() => ({})) : {}, byWear = (score) => Math.max(-0.5, Math.min(1.5, ((70 - score) / 40) * 1.2));
// Where nobody wrote down the paving: as rough as other streets of that kind in this city, and a bit more, because we do not know. A guess is never better than
// good asphalt (3), and never so bad (6) that it closes a street. The state stays "unknown".
// Your rides as you say they were (ridedata.js). What the app tells about them uses these; the recordings stay as they are in "rides".
export const myRides = () => rides.map(asFixed);
function guessTheRest() {
  const usual = new Map(), seen = new Set(), walk = Math.max(US ? 3 : 0, after.predict(SIDEWALK, "footpath").value); after.worn = new Uint8Array(network.count);
  for (let i = 0; i < network.count; i++) { if (after.state[i] === 0) continue; const kind = network.kind(i), key = kind + "/" + network.way[i]; if (seen.has(key)) continue; seen.add(key); const one = usual.get(kind) ?? { sum: 20, n: 4 }; one.sum += after.value[i]; one.n++; usual.set(kind, one); }
  for (let i = 0; i < network.count; i++) { if (after.state[i] === 0) { const one = usual.get(network.kind(i)); after.value[i] = Math.max(3, Math.min(6, one ? one.sum / one.n + 0.5 : 5)); } if (!after.sidewalkKnown[i]) after.sidewalk[i] = walk; const score = worn[i]?.[0]; if (score !== undefined && after.state[i] < 2) { after.value[i] = Math.max(1, Math.min(10, after.value[i] + byWear(score))); after.worn[i] = 1; } }
}
// On foot the phone feels steps, not the street. Such a ride keeps its route, distance and stories, and says nothing about the ground.
export const onFoot = (ride) => ride.mode === "walk" || NO_WHEELS.includes(ride.setup?.kind ?? gears.find((one) => one.id === ride.gear)?.kind);
// Every ride is read with the setup of that day. When your wheels were different then, it counts as another thing, called <gear>~<how it felt>.
// Rides from before the setup was kept are read with what the thing is now, because nobody knows better.
export function asRidden(mine) {
  const all = [...gears], list = mine.map((ride) => {
    if (!GEAR_KINDS[ride.setup?.kind]) return ride; const was = gearOf(ride.setup, ride.gear), now = gears.find((one) => one.id === ride.gear); if (now && Math.abs(feel(now) - feel(was)) < 0.0005) return ride;
    const id = ride.gear + "~" + feel(was).toFixed(3); if (!all.some((one) => one.id === id)) all.push({ ...was, id }); return { ...ride, gear: id };
  }); return [list, all];
}
export function learn() {
  const raw1 = here(), mine = raw1.map(asFixed), [rolled, all] = asRidden(mine.filter((ride) => !onFoot(ride))); Object.assign(after, estimate(network, rolled, all, corrections)); guessTheRest(); felt.clear(); been.clear();
  for (const [street, passes] of matchRides(network, rolled, all)) { felt.set(street, passes); been.add(street); } const beside = raw1.map(everywhere).filter((ride, n) => ride.points.some((p, k) => p.shake !== mine[n].points[k].shake)); if (beside.length) for (const street of matchRides(network, beside, gears).keys()) been.add(street); const walked = mine.filter(onFoot); if (walked.length) for (const street of matchRides(network, walked, gears).keys()) been.add(street);
}
learn();
// The phone app draws its reports on its own map through these two. Here main.js says what to do with them.
export const point = (coordinates, properties = {}) => ({ type: "Feature", properties, geometry: { type: "Point", coordinates } });
export const drawn = (id, features) => extra.drawn?.(id, features);
export { metresBetween, trafficOn, BUSY };

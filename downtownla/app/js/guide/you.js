// Stands in for js/guide/you.js of the older skate app. You: what you ride, and for each thing its own short list of ways you like to go.
// The atlas keeps its garage under its own name ("atlas-garage"). What the older app had is copied once, and that app cannot change it here.
import { garage, gears, after, myRides, felt, network } from "./city.js";
import * as store from "../store.js";
import { GEAR_KINDS, TYPES, feel, describeGear, setType } from "../gear.js";
import { rideMetres } from "../ride.js";

const within = (low, v, high) => Math.max(low, Math.min(high, v));

// ---------------------------------------------------------------- the garage

export { gears };
export const saveGear = () => store.keep("atlas-garage", garage);
export const gear = () => gears.find((one) => one.id === garage.riding) ?? gears[0];
export const mode = () => GEAR_KINDS[gear().kind].mode;
export const ride = (one) => { garage.riding = one.id; open(); saveGear(); };
export function addGear(kind) { const { mode: way, label, ...specs } = GEAR_KINDS[kind], one = { id: crypto.randomUUID(), kind, name: "My " + label.toLowerCase(), ...specs, sure: [] }; setType(one, Object.keys(TYPES[kind])[0]); gears.push(one); garage.ways[one.id] = first(kind); ride(one); return one; }
export function removeGear(one) { if (gears.length < 2) return; const at = gears.indexOf(one); gears.splice(at, 1); delete garage.ways[one.id]; if (garage.riding === one.id) ride(gears[Math.min(at, gears.length - 1)]); else saveGear(); }
export const kilometres = (one) => myRides().filter((r) => r.gear === one.id).reduce((s, r) => s + rideMetres(r), 0) / 1000;
export function storyOf(one) {
  const names = new Map(); let rough = null;
  for (const [street, passes] of felt) { const mine = passes.filter((pass) => String(pass.gear).split("~")[0] === one.id), name = network.name(street); if (!mine.length || !name) continue; names.set(name, (names.get(name) ?? 0) + mine.length * network.length[street]); const raw = mine.reduce((s, pass) => s + pass.raw, 0) / mine.length; if (network.length[street] > 40 && (!rough || raw > rough.raw)) rough = { raw, name }; }
  return { rides: myRides().filter((r) => r.gear === one.id).length, most: [...names].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, rough: rough?.name ?? null };
}
export const feelings = (one) => [["asphalt", "road", "Asphalt"], ["tiles", "footpath", "Tiles"], ["bricks", "road", "Bricks"], ["cobbles", "road", "Cobbles"]].map(([paving, use, label]) => { const rough = Math.min(10, after.predict(paving, use).value * feel(one)); return [label, rough, rough < 2 ? "glides" : rough < 3.5 ? "rolls well" : rough < 5 ? "hums" : rough < 7 ? "rattles" : "shakes you"]; });
export { GEAR_KINDS, feel, describeGear };

// ---------------------------------------------------------------- how you like to go

const mood = (v) => (v <= -7 ? "avoid" : v < -1 ? "rather not" : v <= 1 ? "don’t mind" : v < 7 ? "nice" : "yes please"), much = (v) => (v < 2 ? "don’t mind" : v < 6 ? "a bit" : "a lot");
export const WISHES = { smooth: ["Smooth ground", 0, 10, much], cars: ["Away from cars", 0, 10, much], spots: ["Past skate spots", 0, 10, much], fresh: ["Streets I never rode", 0, 10, much], green: ["Green and trees", 0, 10, much], light: ["Streets with light", 0, 10, much],
  detour: ["Longer way round", 0, 100, (v) => "up to " + v + "%"], up: ["Uphill", -10, 10, mood], down: ["Downhill", -10, 10, mood], limit: ["Never steeper than", 2, 15, (v) => (v >= 15 ? "any" : v + "%")] };
export const LIKES = { ledge: "Ledges", hill: "Hills", smooth: "Smooth streets", park: "Skateparks", bench: "Benches", cover: "Dry places", stairs: "Stairs" };
const NONE = { smooth: 0, cars: 0, spots: 0, fresh: 0, green: 0, light: 0, detour: 40, up: 0, down: 0, limit: 15 };
const built = (id, name, wish, likes = []) => ({ id, name, wish: { ...NONE, ...wish }, likes, from: null });
// The six of the older app, still the same numbers: tests/same_planner_3.py asks both apps for them.
export const ORIGINALS = () => [
  built("smooth", "Smooth", { smooth: 9, cars: 5 }), built("fast", "Fast", { smooth: 2, cars: 1, detour: 5 }), built("playful", "Playful", { smooth: 4, cars: 4, spots: 9, down: 5, detour: 80 }, ["ledge", "park", "bench", "hill", "stairs"]),
  built("explorer", "Explorer", { smooth: 4, cars: 5, spots: 4, fresh: 10, green: 6, detour: 100 }), built("quiet", "Quiet", { smooth: 5, cars: 10, green: 4, light: 4, detour: 60 }, ["smooth", "cover"]), built("flat", "Flat", { smooth: 6, cars: 4, up: -10, down: -3, detour: 50 }, ["ledge", "smooth"]),
];
const old = (...ids) => ids.map((id) => ORIGINALS().find((one) => one.id === id));
const EASY = built("playful", "Playful", { smooth: 6, cars: 4, spots: 5, down: 5, limit: 7, detour: 60 }, ["hill"]);      // easy hills, no ledges or stairs
const START = {
  skateboard: () => old("smooth", "playful", "fast"), cruiser: () => [old("smooth")[0], structuredClone(EASY), old("explorer")[0]], longboard: () => [old("smooth")[0], structuredClone(EASY), old("explorer")[0]],
  inline: () => old("smooth", "quiet", "explorer"), scooter: () => old("smooth", "quiet", "explorer"), escooter: () => old("fast", "quiet", "flat"), bike: () => old("fast", "quiet", "flat"),
  shoes: () => [built("green", "Green", { cars: 5, green: 10, detour: 60 }), old("quiet")[0], old("explorer")[0]], surfboard: () => [],
};
const first = (kind) => { const list = START[kind](); return { list, now: list[0]?.id ?? null }; };
// Anything from a link or from storage is checked: only known wishes, only sensible numbers.
function tidy(one) {
  if (!one || typeof one !== "object" || !one.wish || typeof one.wish !== "object") return null;
  const wish = { ...NONE }; for (const [key, [, low, high]] of Object.entries(WISHES)) if (Number.isFinite(one.wish[key])) wish[key] = Math.round(within(low, one.wish[key], high));
  return { id: String(one.id ?? crypto.randomUUID()).slice(0, 60), name: String(one.name || "A way").slice(0, 30), wish, likes: Array.isArray(one.likes) ? Object.keys(LIKES).filter((key) => one.likes.includes(key)) : [], from: one.from ? String(one.from).slice(0, 30) : null };
}
// Who had a garage before keeps every way, on every thing. Somebody new starts with three that fit.
for (const one of gears) {
  const had = garage.ways[one.id]; if (had) { had.list = had.list.map(tidy).filter(Boolean); continue; }
  const before = garage.before?.profiles?.map(tidy).filter(Boolean); garage.ways[one.id] = garage.before && one.kind !== "surfboard" ? { list: before?.length ? before : ORIGINALS(), now: garage.before.profile ?? "smooth" } : first(one.kind);
}
if (garage.before) { delete garage.before; saveGear(); }
// Of the thing you ride now. With no way at all (a surfboard) the route is simply a quiet one.
const ways = () => garage.ways[gear().id], PLAIN = built("plain", "Shortest", { cars: 3, detour: 10 });
export let profiles = []; function open() { profiles = ways().list; } open();
export const active = () => profiles.find((one) => one.id === ways().now) ?? profiles[0] ?? PLAIN;
export const choose = (one) => { ways().now = one.id; saveGear(); };
export const saveProfiles = saveGear;
export function addProfile(one, to = gear()) { const made = tidy({ ...one, id: undefined }); if (!made) return null; garage.ways[to.id].list.push(made); if (to === gear()) choose(made); else saveGear(); return made; }
export function removeProfile(one) { if (profiles.length < 2) return false; profiles.splice(profiles.indexOf(one), 1); saveGear(); return true; }
// The ones this thing started with. What you made yourself stays; a way of ours that you changed goes back to how it was.
export function originals() { const { list } = first(gear().kind); for (const one of list) { const at = profiles.findIndex((mine) => mine.id === one.id); if (at < 0) profiles.push(one); else profiles[at] = one; } saveGear(); }
export const likes = (kind, one = active()) => kind === "own" || !one.likes.length || one.likes.includes(kind);
// What a way does, in one line, made from its wishes: the strongest three.
const LINE = { smooth: ["smooth ground"], cars: ["away from cars"], spots: ["past skate spots"], fresh: ["new streets"], green: ["green"], light: ["streets with light"], up: ["likes uphill", "avoids uphill"], down: ["likes downhill", "avoids downhill"] };
export const strongest = ({ wish }, n = 3) => Object.keys(LINE).map((key) => [Math.abs(wish[key]), key]).filter(([v]) => v > 1).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, key]) => key);
export function saysWay(one) { const { wish } = one, out = strongest(one).map((key) => (wish[key] < 0 ? LINE[key][1] : LINE[key][0])); if (wish.limit < 15) out.push("never steeper than " + wish.limit + "%"); out.push(wish.detour < 8 ? "hardly longer than the shortest" : "up to " + wish.detour + "% longer"); const text = out.join(", "); return text[0].toUpperCase() + text.slice(1); }

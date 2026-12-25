// You: what you ride, and the ways you like to move. A profile is a full set of wishes plus the
// kinds of spots you are into. Both stay in this browser; a profile can travel in a link.

import { gears, after, rides, felt, network } from "./city.js";
import * as store from "../store.js";
import { GEAR_KINDS, feel, describeGear } from "../gear.js";
import { rideMetres } from "../ride.js";

const within = (low, v, high) => Math.max(low, Math.min(high, v));

// ---------------------------------------------------------------- the garage

export { gears };
const using = store.read("using", {});         // per way of travelling, as the first app keeps it
let riding = using[store.read("mode", "skate")] ?? gears[0].id;
export const gear = () => gears.find((one) => one.id === riding) ?? gears[0];
export const mode = () => GEAR_KINDS[gear().kind].mode;
export const ride = (one) => { riding = one.id; using[mode()] = one.id; store.keep("using", using); store.keep("mode", mode()); };
export const saveGear = () => store.keep("gears", gears);
export function addGear(kind) { const { mode: way, label, ...specs } = GEAR_KINDS[kind], one = { id: crypto.randomUUID(), kind, name: label, ...specs }; gears.push(one); saveGear(); ride(one); return one; }
export function removeGear(one) { if (gears.length < 2) return; gears.splice(gears.indexOf(one), 1); saveGear(); if (riding === one.id) ride(gears[0]); }
export const kilometres = (one) => rides.filter((r) => r.gear === one.id).reduce((s, r) => s + rideMetres(r), 0) / 1000;
// What the rides on this one say: how often, the street you ride most, and the roughest you felt.
export function storyOf(one) {
  const names = new Map(); let rough = null;
  for (const [street, passes] of felt) { const mine = passes.filter((pass) => pass.gear === one.id), name = network.name(street); if (!mine.length || !name) continue; names.set(name, (names.get(name) ?? 0) + mine.length * network.length[street]); const raw = mine.reduce((s, pass) => s + pass.raw, 0) / mine.length; if (network.length[street] > 40 && (!rough || raw > rough.raw)) rough = { raw, name }; }
  return { rides: rides.filter((r) => r.gear === one.id).length, most: [...names].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, rough: rough?.name ?? null };
}
export const feelings = (one) => [["asphalt", "road", "Asphalt"], ["tiles", "footpath", "Tiles"], ["bricks", "road", "Bricks"], ["cobbles", "road", "Cobbles"]].map(([paving, use, label]) => { const rough = Math.min(10, after.predict(paving, use).value * feel(one)); return [label, rough, rough < 2 ? "glides" : rough < 3.5 ? "rolls well" : rough < 5 ? "hums" : rough < 7 ? "rattles" : "shakes you"]; });
export { GEAR_KINDS, feel, describeGear };

// ---------------------------------------------------------------- profiles

const mood = (v) => (v <= -7 ? "avoid" : v < -1 ? "rather not" : v <= 1 ? "don’t mind" : v < 7 ? "nice" : "yes please"), much = (v) => (v < 2 ? "don’t mind" : v < 6 ? "a bit" : "a lot");
export const WISHES = { smooth: ["Smooth ground", 0, 10, much], cars: ["Away from cars", 0, 10, much], spots: ["Past skate spots", 0, 10, much], fresh: ["Streets I never rode", 0, 10, much], green: ["Green and trees", 0, 10, much], light: ["Streets with light", 0, 10, much],
  detour: ["Longer way round", 0, 100, (v) => "up to " + v + "%"], up: ["Uphill", -10, 10, mood], down: ["Downhill", -10, 10, mood], limit: ["Never steeper than", 2, 15, (v) => (v >= 15 ? "any" : v + "%")] };
export const LIKES = { ledge: "Ledges", hill: "Hills", smooth: "Smooth streets", park: "Skateparks", bench: "Benches", cover: "Dry places", stairs: "Stairs" };
const NONE = { smooth: 0, cars: 0, spots: 0, fresh: 0, green: 0, light: 0, detour: 40, up: 0, down: 0, limit: 15 };
const built = (id, name, wish, likes) => ({ id, name, wish: { ...NONE, ...wish }, likes, from: null });
const START = () => [
  built("smooth", "Smooth", { smooth: 9, cars: 5 }, []),
  built("fast", "Fast", { smooth: 2, cars: 1, detour: 5 }, []),
  built("playful", "Playful", { smooth: 4, cars: 4, spots: 9, down: 5, detour: 80 }, ["ledge", "park", "bench", "hill", "stairs"]),
  built("explorer", "Explorer", { smooth: 4, cars: 5, spots: 4, fresh: 10, green: 6, detour: 100 }, []),
  built("quiet", "Quiet", { smooth: 5, cars: 10, green: 4, light: 4, detour: 60 }, ["smooth", "cover"]),
  built("flat", "Flat", { smooth: 6, cars: 4, up: -10, down: -3, detour: 50 }, ["ledge", "smooth"]),
];
export const isBuilt = (one) => START().some(({ id }) => id === one.id);
// Anything from a link or from storage is checked: only known wishes, only sensible numbers.
function tidy(one) {
  if (!one || typeof one !== "object" || !one.wish || typeof one.wish !== "object") return null;
  const wish = { ...NONE }; for (const [key, [, low, high]] of Object.entries(WISHES)) if (Number.isFinite(one.wish[key])) wish[key] = Math.round(within(low, one.wish[key], high));
  return { id: String(one.id ?? crypto.randomUUID()).slice(0, 60), name: String(one.name || "A way").slice(0, 30), wish, likes: Array.isArray(one.likes) ? Object.keys(LIKES).filter((key) => one.likes.includes(key)) : [], from: one.from ? String(one.from).slice(0, 30) : null };
}
const stored = store.read("profiles", null), read = Array.isArray(stored) ? stored.map(tidy).filter(Boolean) : [];
export const profiles = read.length ? read : START();
let now = store.read("profile", "smooth");
export const active = () => profiles.find((one) => one.id === now) ?? profiles[0];
export const choose = (one) => { now = one.id; store.keep("profile", now); };
export const saveProfiles = () => store.keep("profiles", profiles);
export function addProfile(one) { const made = tidy({ ...one, id: undefined }); if (!made) return null; profiles.push(made); saveProfiles(); choose(made); return made; }
export function removeProfile(one) { if (profiles.length < 2) return; profiles.splice(profiles.indexOf(one), 1); saveProfiles(); }
export function putBack(one) { const was = START().find(({ id }) => id === one.id); if (was) { Object.assign(one, was); saveProfiles(); } }
export const likes = (kind, one = active()) => kind === "own" || !one.likes.length || one.likes.includes(kind);
export const linkTo = ({ name, wish, likes }) => location.href.split("#")[0] + "#way=" + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ name, wish, likes })))));
export function fromLink(hash) { const text = hash.match(/^#way=(.+)$/)?.[1]; if (!text) return null; try { const one = tidy({ ...JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(text))))), id: undefined }); return one && { ...one, from: "a friend" }; } catch { return null; } }

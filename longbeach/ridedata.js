// What you corrected about a ride, kept apart from the recording. The recording itself never changes, so it can always be had back.
// The shape is the one of Groundwork (harvester/groundwork/edits.py):
//   about   { stance, riding, phone, note } for the whole ride. Missing means: not known.
//   parts   [{ from, to, field, value }], in points: what was different for a while. A later one wins.
//   moved   { point: [lng, lat, sure] }; sure is 1 where you said "here it was", 0 for a point that came along with its neighbour.
// And two things that only the app knows:
//   gear    { id, mode, setup }: what you rode, when that was written down wrong
//   places  [{ from, to, place }]: "sidewalk" where the map has no line of its own for it. What it felt there says nothing about the road.
import * as store from "./app/js/store.js";

await store.ready();
const KEY = "atlas-ride-fixes", all = store.read(KEY, {}), made = new Map(), copy = (one) => JSON.parse(JSON.stringify(one));
export const EMPTY = { about: {}, parts: [], moved: {} };
export const has = (id) => !!all[id];
// What the ride said by itself, as what you begin with.
export const told = (ride) => ({ about: Object.fromEntries([["stance", ride.stance], ["riding", ride.riding], ["phone", ride.carried]].filter(([, v]) => v)), parts: (ride.changes ?? []).filter((one) => one.carried && one.point < ride.points.length).map((one) => ({ from: one.point, to: ride.points.length - 1, field: "phone", value: one.carried })), moved: {} });
export const editOf = (ride) => copy(all[ride.id] ?? told(ride));
export function put(id, edit) { if (edit) all[id] = { ...copy(edit), date: new Date().toISOString().slice(0, 10) }; else delete all[id]; made.delete(id); store.keep(KEY, all); }
export const raw = (id) => (all[id] ? copy(all[id]) : null);
export const dateOf = (id) => all[id]?.date ?? null;

// The ride as you say it was. Without a correction it is the recording itself.
export function asFixed(ride) {
  const edit = all[ride.id]; if (!edit) return ride; const had = made.get(ride.id); if (had?.of === ride) return had.is;
  const off = (n) => (edit.places ?? []).some((one) => n >= one.from && n <= one.to);
  const points = ride.points.map((p, n) => { const to = edit.moved?.[n], quiet = off(n); return to || quiet ? { ...p, ...(to ? { lng: to[0], lat: to[1] } : {}), ...(quiet ? { shake: null } : {}) } : p; });
  const is = { ...ride, points, stance: edit.about.stance ?? null, riding: edit.about.riding ?? null, carried: edit.about.phone ?? null, ...(edit.gear ? { gear: edit.gear.id, mode: edit.gear.mode, setup: edit.gear.setup } : {}) };
  made.set(ride.id, { of: ride, is }); return is;
}
// The same places, but with what it felt: for where you have been.
export const everywhere = (ride) => { const one = asFixed(ride); return one === ride ? ride : { ...one, points: one.points.map((p, n) => (p.shake === null ? { ...p, shake: ride.points[n].shake } : p)) }; };

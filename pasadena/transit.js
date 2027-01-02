// Plans with the timetable, on this device: which bus or train, from which stop, and when. A simple RAPTOR: round by round, each round one more vehicle.
// No screen in here. Times are seconds since midnight of the day asked for; more than 86400 is after the next midnight.
// How to get to a stop is first guessed from the distance. For the answer it is worked out by the normal planner, and asked again when the guess was wrong.

const MOST = 3, CHANGE = 90, WALK = 1.25, ROUND = 1.35, REACH = 260;      // vehicles, seconds to change, metres a second on foot, how much longer a street is than a straight line, metres to another stop

export function readTimetable(raw, toMap) {
  const stops = raw.stops.map(([name, lon, lat, platform], id) => { const [x, z] = toMap(lon, lat); return { id, name, platform, x, z, at: [] }; }), profiles = raw.profiles.map((list) => { const comes = [0], goes = [0]; let t = 0; for (let k = 0; k < list.length; k += 2) { t += list[k]; comes.push(t); t += list[k + 1]; goes.push(t); } return { comes, goes }; });
  const lines = raw.lines.map(([name, kind, by, colour]) => ({ name, kind, by, colour }));
  const patterns = raw.patterns.map((one, id) => { const trips = []; for (let k = 0; k < one.t.length; k += 3) trips.push({ n: k / 3, runs: raw.runs[one.t[k]], start: one.t[k + 1], times: profiles[one.t[k + 2]] }); one.s.forEach((stop, k) => stops[stop].at.push([id, k])); return { id, line: lines[one.l], head: one.h, stops: one.s, shape: one.g ?? null, noOn: new Set(one.no ?? []), noOff: new Set(one.nx ?? []), trips }; });
  const shapes = new Map(), shape = (n) => { if (!shapes.has(n)) { const out = [], flat = raw.shapes[n]; let x = 0, y = 0; for (let k = 0; k < flat.length; k += 2) { x += flat[k]; y += flat[k + 1]; out.push(toMap(x / 1e5, y / 1e5)); } shapes.set(n, out); } return shapes.get(n); };
  const cells = new Map(); for (const s of stops) { const key = Math.floor(s.x / REACH) + "_" + Math.floor(s.z / REACH); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
  const beside = (s) => (s.near ??= [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(Math.floor(s.x / REACH) + i + "_" + (Math.floor(s.z / REACH) + j)) ?? [])).map((o) => [o.id, Math.hypot(o.x - s.x, o.z - s.z)]).filter(([id, d]) => id !== s.id && d < REACH).map(([id, d]) => [id, Math.round((d * ROUND) / WALK) + 30]));
  return { days: raw.days, made: raw.made, stops, lines, patterns, shape, beside };
}
// "121 BELMONT SHORE TO PCH" for line 121 becomes "Belmont Shore to Pch".
export const headOf = ({ head, name }) => { const s = String(head).replace(new RegExp("^" + String(name).replace(/\W/g, "\\$&") + "\\s+"), ""); return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-\/(])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (To|Via|And|Of|At) /g, (one) => one.toLowerCase()).replace(/ Via$/, "").replace(/\b(Lbcc|Csulb|Va|Pch)\b/g, (one) => one.toUpperCase()) : s; };
export const covers = (table, day) => table.days.includes(day);

// The first trip of a pattern that leaves stop k at t or later. Yesterday counts too: a bus of 24:30 rides now.
function first(table, pattern, k, t, day, late) {
  let best = null; for (const [shift, bit] of [[0, day], [-86400, day - 1]]) { if (bit < 0) continue; for (const trip of pattern.trips) { if (!((trip.runs / 2 ** bit) & 1) || (!shift && late?.get(pattern.id + "/" + trip.n) === null)) continue; const more = shift ? 0 : late?.get(pattern.id + "/" + trip.n) ?? 0, goes = trip.start + trip.times.goes[k] + shift + more; if (goes >= t && (!best || goes < best.goes)) best = { trip, goes, shift, late: more, known: !shift && !!late?.has(pattern.id + "/" + trip.n) }; } } return best;
}

// from, to: Map of stop to seconds. Gives for each number of vehicles the soonest way: [{ comes, rides: [{ pattern, trip, on, off, goes, comes }], first stop, last stop }]
export function search(table, { day, t, from, to, late = null, most = MOST }) {
  const n = day === null ? -1 : table.days.indexOf(day); if (n < 0) return []; const best = new Map(), rounds = [new Map()], found = []; let least = Infinity;
  for (const [stop, s] of from) { rounds[0].set(stop, { t: t + s }); best.set(stop, t + s); }
  for (let round = 1; round <= most; round++) {
    const before = rounds[round - 1], now = new Map(), queue = new Map(); for (const [stop, one] of before) { if (one.old) continue; for (const [p, k] of table.stops[stop].at) if (!queue.has(p) || queue.get(p) > k) queue.set(p, k); }
    for (const [p, begin] of queue) {
      const pattern = table.patterns[p]; let on = null, at = 0;
      for (let k = begin; k < pattern.stops.length; k++) {
        const stop = pattern.stops[k]; if (on && !pattern.noOff.has(k)) { const comes = on.trip.start + on.trip.times.comes[k] + on.shift + on.late; if (comes < Math.min(best.get(stop) ?? Infinity, least)) { best.set(stop, comes); now.set(stop, { t: comes, ride: { pattern, trip: on.trip, on: at, off: k, goes: on.goes, comes, late: on.late, live: on.known, shift: on.shift } }); } }
        const was = before.get(stop); if (!was || was.old || pattern.noOn.has(k) || k === pattern.stops.length - 1) continue; const ready = was.t + (round > 1 && was.ride ? CHANGE : 0); if (on && ready > on.trip.start + on.trip.times.goes[k] + on.shift + on.late) continue; const next = first(table, pattern, k, ready, n, late); if (next && (!on || next.goes < on.trip.start + on.trip.times.goes[k] + on.shift + on.late)) { on = next; at = k; }
      }
    }
    for (const [stop, one] of [...now]) if (one.ride) for (const [other, s] of table.beside(table.stops[stop])) { const comes = one.t + s; if (comes < (best.get(other) ?? Infinity)) { best.set(other, comes); now.set(other, { t: comes, walk: stop, seconds: s }); } }
    let end = null; for (const [stop, s] of to) { const one = now.get(stop); if (one && one.t + s < least) { least = one.t + s; end = stop; } }
    if (end !== null) { const parts = []; let stop = end, r = round; const last = end; while (r > 0) { const one = rounds[r]?.get(stop) ?? now.get(stop); if (one.walk !== undefined) { parts.unshift({ walk: true, from: one.walk, to: stop, seconds: one.seconds }); stop = one.walk; continue; } parts.unshift(one.ride); stop = one.ride.pattern.stops[one.ride.on]; r--; } found.push({ comes: least, parts, first: stop, last }); }
    if (!now.size) break; rounds.push(now);
  }
  return found;
}

// Stops that are worth riding to: of every line the closest two, and no further than you like.
export function around(table, spot, reach, speed) {
  const per = new Map(); for (const s of table.stops) { const d = Math.hypot(s.x - spot.x, s.z - spot.z); if (d > reach) continue; for (const [p] of s.at) { const list = per.get(p) ?? []; list.push([d, s.id]); list.sort((a, b) => a[0] - b[0]); per.set(p, list.slice(0, 2)); } } const out = new Map(); for (const list of per.values()) for (const [d, id] of list) out.set(id, Math.round((d * ROUND) / speed) + 25); return out;
}
// The one that leaves later on the same line, from the same stop to the same stop. In seconds later, or null when none comes any more today.
export function nextOne(table, day, ride) { const n = table.days.indexOf(day), a = ride.pattern.stops[ride.on], b = ride.pattern.stops[ride.off]; let best = null; for (const pattern of table.patterns) { if (pattern.line !== ride.pattern.line) continue; const i = pattern.stops.indexOf(a), j = pattern.stops.indexOf(b, i + 1); if (i < 0 || j < 0) continue; const next = first(table, pattern, i, ride.goes + 61, n, null); if (next && (best === null || next.goes < best)) best = next.goes; } return best === null ? null : best - ride.goes; }

// The line on the map between two stops of a ride, along the road or the rails when the timetable has that.
export function lineOf(table, { pattern, on, off }) {
  const some = pattern.stops.slice(on, off + 1).map((id) => [table.stops[id].x, table.stops[id].z]); if (pattern.shape === null) return some; const line = table.shape(pattern.shape), close = (x, z, from) => { let best = [Infinity, 0, x, z]; for (let k = Math.max(1, from); k < line.length; k++) { const [a, b] = line[k - 1], dx = line[k][0] - a, dz = line[k][1] - b, q = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a - dx * q, z - b - dz * q); if (d < best[0] - 0.5) best = [d, k, a + dx * q, b + dz * q]; } return best; };
  const a = close(...some[0], 1), b = close(...some.at(-1), a[1]); return a[0] > 150 || b[0] > 150 ? some : [[a[2], a[3]], ...line.slice(a[1], b[1]), [b[2], b[3]]];
}

// legOf(a, b, how) is the normal planner: { seconds, ... } or null; how is "ride" or "walk". speed in metres a second, for the first guess.
// Gives { leave, comes, parts: [{ kind: "ride" | "walk" | "vehicle", … }], changes, metres } or null.
export function planWith(table, a, b, { day, t, legOf, speed, reach = 2600, walkAfter = false, late = null, pace = 1 }) {
  const from = around(table, a, reach, speed), to = around(table, b, walkAfter ? Math.min(reach, 1100) : reach, walkAfter ? WALK : speed), legs = new Map(), sure = new Set(), leg = (stop, last) => { const key = stop + (last ? "b" : "a"); if (!legs.has(key)) { const s = table.stops[stop]; legs.set(key, last ? legOf(s, b, walkAfter ? "walk" : "ride") : legOf(a, s, "ride")); } return legs.get(key); };
  for (let turn = 0; turn < 14; turn++) {
    const all = search(table, { day, t, from, to, late }); if (!all.length) return null; const one = all.map((w, k) => [w.comes + k * 240, w]).sort((p, q) => p[0] - q[0])[0][1]; let again = false;
    for (const [stop, map, last] of [[one.first, from, false], [one.last, to, true]]) { const key = stop + (last ? "b" : "a"); if (sure.has(key)) continue; sure.add(key); const got = leg(stop, last); if (!got) { map.delete(stop); again = true; continue; } const real = Math.round(got.seconds * pace); if (Math.abs(real - map.get(stop)) > 20) again = true; map.set(stop, real); }
    if (again) continue; const rides = one.parts.filter((p) => !p.walk), begin = leg(one.first, false), end = leg(one.last, true), leave = Math.max(t, rides[0].goes - from.get(one.first) - 90);
    const parts = [{ kind: "ride", got: begin, seconds: from.get(one.first), to: table.stops[one.first] }, ...one.parts.map((p) => (p.walk ? { kind: "walk", from: table.stops[p.from], to: table.stops[p.to], seconds: p.seconds, line: [[table.stops[p.from].x, table.stops[p.from].z], [table.stops[p.to].x, table.stops[p.to].z]] } : { kind: "vehicle", what: p.pattern.line.kind, name: p.pattern.line.name, by: p.pattern.line.by, colour: p.pattern.line.colour, head: p.pattern.head, from: table.stops[p.pattern.stops[p.on]], to: table.stops[p.pattern.stops[p.off]], stops: p.off - p.on, goes: p.goes, comes: p.comes, late: p.late, live: p.live, next: nextOne(table, day, p), line: lineOf(table, p) })), { kind: walkAfter ? "walk" : "ride", got: end, seconds: to.get(one.last), from: table.stops[one.last] }];
    return { leave, comes: one.comes, parts, changes: rides.length - 1, riding: (begin.metres ?? 0) + (end.metres ?? 0) };
  }
  return null;
}

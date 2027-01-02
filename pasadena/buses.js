// Buses that drive. Every bus follows the line of its trip by the timetable (pack/transit.json); its last known place, or else how late the
// company says it is, corrects that. So between two answers its place is estimated. No screen in here.
import { ROOT, toMap, inside } from "./world.js";
import { headOf } from "./transit.js";
import { when } from "./clock.js";

const OFF = 120, OLD = 600, EDGE = [120, 60];      // metres from its line before we no longer believe it is on it; seconds after which a place says nothing; seconds that a bus stands at its first and last stop
let raw = null, asked = null; export const timetable = () => (asked ??= fetch(ROOT + "pack/transit.json").then((r) => { if (!r.ok) throw new Error("no timetable"); return r.json(); }).then((got) => (raw = got)).catch((error) => { asked = null; throw error; }));

// ---------------------------------------------------------------- the line of a pattern in metres, and where its stops lie along it

const ways = new Map();
function wayOf(p) {
  if (ways.has(p)) return ways.get(p); const one = raw.patterns[p], line = []; let way = null;
  if (one.g !== undefined) { const flat = raw.shapes[one.g]; let x = 0, y = 0, d = 0; for (let k = 0; k < flat.length; k += 2) { x += flat[k]; y += flat[k + 1]; const [a, b] = toMap(x / 1e5, y / 1e5), last = line.at(-1); if (last) d += Math.hypot(a - last[0], b - last[1]); if (!last || d > last[2]) line.push([a, b, d]); } }
  if (line.length > 1) way = { line, at: stopsAlong(line, one.s.map((n) => toMap(raw.stops[n][1], raw.stops[n][2]))) }; ways.set(p, way); return way;
}
// All places where the line comes close to a point: [metres off, metres along].
function closeTo(line, x, z, more) {
  const out = []; let least = Infinity; for (let k = 1; k < line.length; k++) { const [a, b, c] = line[k - 1], [p, q, r] = line[k], size = (p - a) ** 2 + (q - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (p - a) + (z - b) * (q - b)) / size)), off = Math.hypot(a + (p - a) * t - x, b + (q - b) * t - z); if (off < least) least = off; if (off < least + more) out.push([off, c + (r - c) * t]); }
  return out.filter(([off]) => off < least + more);
}
// A line can pass the same corner twice, so the stops are placed together: in the right order, and as close to the line as possible.
function stopsAlong(line, stops) {
  let before = [[0, 0, null]]; for (const [x, z] of stops) { const now = []; for (const [off, d] of closeTo(line, x, z, 35)) { let best = null; for (const one of before) if (one[1] <= d + 1 && (!best || one[0] < best[0])) best = one; if (best) now.push([best[0] + off, Math.max(d, best[1]), best]); } if (!now.length) return stops.map((_, k) => (line.at(-1)[2] * k) / (stops.length - 1)); before = now; }
  const out = []; let one = before.reduce((a, b) => (b[0] < a[0] ? b : a)); while (one[2]) { out.unshift(one[1]); one = one[2]; } return out;
}
// When it comes and goes at every stop, in seconds since midnight. Timetables count in whole minutes, so stops in the same minute share it by their distance.
const rowsOf = (p, start, profile) => {
  const { at } = wayOf(p), times = raw.profiles[profile], rows = [[at[0], start, start]]; let t = start; for (let k = 0; k < times.length; k += 2) { const comes = t + times[k]; t = comes + times[k + 1]; rows.push([at[k / 2 + 1], comes, t]); }
  for (let a = 0; a < rows.length - 1; a++) { let b = a + 1; while (b < rows.length - 1 && rows[b][1] === rows[a][2] && rows[b][1] === rows[b][2]) b++; if (b > a + 1) { const all = rows[b][0] - rows[a][0] || 1, [from, to] = [rows[a][2], rows[b][1]]; for (let k = a + 1; k < b; k++) rows[k][1] = rows[k][2] = from + ((to - from) * (rows[k][0] - rows[a][0])) / all; a = b - 1; } } return rows;
};
const metresAt = (rows, t) => { if (t <= rows[0][2]) return rows[0][0]; for (let k = 1; k < rows.length; k++) { if (t < rows[k][1]) { const q = (t - rows[k - 1][2]) / Math.max(1, rows[k][1] - rows[k - 1][2]); return rows[k - 1][0] + (rows[k][0] - rows[k - 1][0]) * ((q * q * (3 - 2 * q)) * 0.35 + q * 0.65); } if (t <= rows[k][2]) return rows[k][0]; } return rows.at(-1)[0]; };
const secondsAt = (rows, d, guess) => { for (let k = 0; k < rows.length; k++) if (Math.abs(rows[k][0] - d) < 25 && guess >= rows[k][1] && guess <= rows[k][2]) return guess; if (d <= rows[0][0]) return rows[0][2]; for (let k = 1; k < rows.length; k++) if (d <= rows[k][0]) return rows[k - 1][2] + (rows[k][1] - rows[k - 1][2]) * ((d - rows[k - 1][0]) / (rows[k][0] - rows[k - 1][0] || 1)); return rows.at(-1)[1]; };
const pointAt = (line, d) => { let a = 0, b = line.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (line[m][2] >= d) b = m; else a = m; } const [p, q] = [line[a], line[b]], t = Math.max(0, Math.min(1, (d - p[2]) / (q[2] - p[2] || 1))); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, Math.atan2(-(q[1] - p[1]), q[0] - p[0])]; };

// ---------------------------------------------------------------- what the company told us

const said = { places: new Map(), loose: [], late: new Map(), gone: new Set(), lateAt: 0 };
export function hearPlaces(list) {
  said.loose = list.filter((one) => !one.trip?.length); for (const one of list) for (const [p, n] of one.trip ?? []) { const id = p + "/" + n, old = said.places.get(id); if (!old || one.when > old.when) said.places.set(id, one); }
}
export function hearLate(got) { said.late = new Map(got.list.map(([p, n, s]) => [p + "/" + n, s])); said.gone = new Set((got.gone ?? []).map(([p, n]) => p + "/" + n)); said.lateAt = Date.now() / 1000; look = 0; }

// At another moment nothing that was said counts any more.
export function forget() { said.places.clear(); said.loose = []; said.late.clear(); said.gone.clear(); said.lateAt = 0; riding.clear(); look = 0; }

// ---------------------------------------------------------------- which buses ride now

const riding = new Map(); let look = 0;
function choose(clock) {
  const now = Date.now() / 1000, seen = new Set(); if (now - said.lateAt > 900) { said.late.clear(); } for (const [id, one] of said.places) if (now - one.when > OLD) said.places.delete(id);
  for (const [day, shift] of [[clock.day, 0], [clock.before, 86400]]) {
    const bit = raw.days.indexOf(day); if (bit < 0) continue;
    raw.patterns.forEach((pattern, p) => {
      if (raw.lines[pattern.l][1] !== "bus") return;
      for (let k = 0; k < pattern.t.length; k += 3) {
        const start = pattern.t[k + 1] - shift; if (start > clock.seconds + 3700 || start < clock.seconds - 5 * 3600 || !((raw.runs[pattern.t[k]] / 2 ** bit) & 1)) continue; const id = p + "/" + k / 3; if (said.gone.has(id) && !shift) continue;
        const old = riding.get(id), late = !shift ? said.late.get(id) ?? null : null, place = said.places.get(id), known = old?.lateness ?? late ?? 0; if (!old && !place && (start + known > clock.seconds + EDGE[0] || start + known + lengthOf(pattern.t[k + 2]) < clock.seconds - EDGE[1])) continue;
        const way = wayOf(p); if (!way) continue; const one = old ?? { bus: true, id, p, n: k / 3, shift, line: raw.lines[pattern.l][0], colour: raw.lines[pattern.l][3], to: headOf({ head: pattern.h, name: raw.lines[pattern.l][0] }), way, rows: rowsOf(p, pattern.t[k + 1], pattern.t[k + 2]).map((row) => row.map((v, q) => (q ? v - shift : v))), stops: pattern.s }; learn(one, place, late, clock, now);
        if (clock.seconds - one.lateness < one.rows[0][2] - EDGE[0] || clock.seconds - one.lateness > one.rows.at(-1)[1] + EDGE[1]) continue; seen.add(id); riding.set(id, one);
      }
    });
  }
  for (const id of riding.keys()) if (!seen.has(id)) riding.delete(id);
}
const lengths = new Map(), lengthOf = (n) => { if (!lengths.has(n)) lengths.set(n, raw.profiles[n].reduce((a, b) => a + b, 0)); return lengths.get(n); };
// how: place (it said where it was), late (the company said how late it is) or table (nobody said anything, so it goes by the timetable).
function learn(one, place, late, clock, now) {
  if (place && place.when !== one.when) {
    const then = clock.seconds - (now - place.when), [x, z] = toMap(...place.at), guess = metresAt(one.rows, then - (one.lateness ?? late ?? 0)), near = closeTo(one.way.line, x, z, 30).sort((a, b) => Math.abs(a[1] - guess) - Math.abs(b[1] - guess))[0];
    if (near && near[0] < OFF) { let lateness = then - secondsAt(one.rows, near[1], then - (one.lateness ?? late ?? 0)); if (near[1] <= one.rows[0][0] + 40) lateness = Math.max(late ?? 0, then - one.rows[0][2], 0); if (Math.abs(lateness) < 2700 && (late === null || Math.abs(lateness - late) < 600)) { Object.assign(one, { lateness, how: "place", when: place.when, seen: [x, z] }); return; } }
  }
  if (one.how === "place" && now - one.when < OLD) return; if (late !== null) Object.assign(one, { lateness: late, how: "late", when: null, seen: null }); else Object.assign(one, { lateness: one.lateness ?? 0, how: "table", when: null, seen: null });
}
// Called for every picture. A correction is driven off, not jumped: a bus that is behind goes a bit faster, one that is ahead waits.
let before = 0; export function run(clock) {
  if (!raw) return []; const t = Date.now(), gone = Math.min(1, (t - before) / 1000); before = t; if (t - look > 5000) { look = t; choose(clock); } const out = [];
  for (const one of riding.values()) {
    const aim = metresAt(one.rows, clock.seconds - one.lateness); if (one.d === undefined || Math.abs(aim - one.d) > 700) one.d = aim; else if (aim > one.d) one.d = Math.min(aim, one.d + (13 + (aim - one.d) * 0.05) * gone);
    const [x, z, way] = pointAt(one.way.line, one.d), turn = one.turn === undefined ? way : one.turn + Math.atan2(Math.sin(way - one.turn), Math.cos(way - one.turn)) * Math.min(1, gone * 4); one.turn = turn; one.x = x; one.z = z; if (inside(x, z)) out.push(one);
  }
  // A bus that told where it is, but not on which trip: it stands where it was.
  for (const one of said.loose) { if (t / 1000 - one.when > 300) continue; const [x, z] = toMap(...one.at); if (inside(x, z)) out.push({ bus: true, id: "loose-" + one.id, line: one.line, to: one.to, x, z, turn: null, how: "loose", when: one.when, seen: [x, z] }); } return out;
}
export const nextStops = (one, clock) => (one.rows ? one.rows.map((row, k) => [raw.stops[one.stops[k]][0], row[1] + one.lateness - clock.seconds, row[0]]).filter(([, s, d]) => s > -20 && d >= one.d - 30).map(([name, s]) => [name, s]) : []);
// The next buses at a stop by the timetable, for when nobody can tell it live. The stop is found by its name and place.
export async function dueAt(name, at, clock) {
  await timetable(); const [x, z] = toMap(...at), here = new Set(raw.stops.map((one, k) => [one, k]).filter(([one]) => { if (one[0] !== name) return false; const [a, b] = toMap(one[1], one[2]); return Math.hypot(a - x, b - z) < 60; }).map(([, k]) => k)), out = [];
  for (const [day, shift] of [[clock.day, 0], [clock.before, 86400]]) { const bit = raw.days.indexOf(day); if (bit < 0) continue; raw.patterns.forEach((one, p) => { if (raw.lines[one.l][1] !== "bus") return; one.s.forEach((stop, k) => { if (!here.has(stop) || k === one.s.length - 1 || one.no?.includes(k)) return; for (let q = 0; q < one.t.length; q += 3) { if (!((raw.runs[one.t[q]] / 2 ** bit) & 1) || !shift && said.gone.has(p + "/" + q / 3)) continue; let t = one.t[q + 1] - shift; const times = raw.profiles[one.t[q + 2]]; for (let i = 0; i < k * 2; i++) t += times[i]; const s = t - clock.seconds; if (s > -30 && s < 7200) out.push({ line: raw.lines[one.l][0], to: headOf({ head: one.h, name: raw.lines[one.l][0] }), when: when() / 1000 + s }); } }); }); }
  return out.sort((a, b) => a.when - b.when).slice(0, 8);
}
export const covers = (day) => (raw ? raw.days.includes(day) : null);
export const lineOf = (one) => one.way?.line.map(([x, z]) => [x, z]) ?? null;

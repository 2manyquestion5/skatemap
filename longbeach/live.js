// What moves now: buses and trains on their line, corrected with what the companies say, shared bikes at their stations, planes, and roadworks.
// Asked again every 20 seconds (planes and delays every minute, roadworks every quarter of an hour), only while it is switched on.
import { CITY, ROOT, toMap, inside, index } from "./world.js";
import { HERE } from "./sources.js";
import { can, answer as direct } from "./direct.js";
import * as buses from "./buses.js";
import * as clock from "./clock.js";
export { timetable, nextStops, lineOf } from "./buses.js";

// make/publish.py turns this on: a website has no server.py that asks for us.
export const ONLINE = true; const get = async (path) => { if (ONLINE) return direct(path); const answer = await fetch("live/" + path); if (!answer.ok) throw new Error("no answer"); return answer.json(); };

export const KINDS = ["buses", "trains", "works", "bikes", "planes"], KEY = { buses: "bus", bikes: "bike", planes: "plane", trains: "train", works: "works" };
// Online the buses of Groningen and Santa Barbara only have their timetable: those two services do not answer another website.
export const told = { buses: ONLINE ? can.buses : !HERE[CITY].silent, trains: CITY === "groningen" && !ONLINE };
export const has = Object.fromEntries(KINDS.map((kind) => [kind, !!HERE[CITY][KEY[kind]] && (kind === "buses" || !ONLINE || can[kind] !== false)]));
export const on = Object.fromEntries(KINDS.map((kind) => [kind, false])), now = Object.fromEntries(KINDS.map((kind) => [kind, []])), trouble = Object.fromEntries(KINDS.map((kind) => [kind, null]));
let changed = () => {}, timer = 0, planesAt = 0, worksAt = 0, lateAt = 0; export const whenChanged = (act) => { changed = act; };
const place = (one) => { const [x, z] = toMap(one.at[0], one.at[1]); return { ...one, x, z }; };
export async function ask(kind) {
  if (!has[kind]) return []; if (kind === "trains") return loadTrains(); if (kind === "buses") return askBuses(); if (kind === "works") return askWorks(); if (clock.away()) { now[kind] = []; changed(kind); return []; }       // where a plane or a shared bike is, is only known now
  if (kind === "planes") { if (Date.now() - planesAt < 55000) return now.planes; planesAt = Date.now(); }
  try { const got = await get(CITY + "/" + kind); if (got.error) throw new Error(got.error); const list = got.list.map(place); now[kind] = kind === "planes" ? list.filter((one) => Math.hypot(one.x, one.z) < 26000).map(onItsWay) : list.filter((one) => inside(one.x, one.z)); trouble[kind] = null; if (clock.away()) now[kind] = []; }
  catch (error) { trouble[kind] = error.message; now[kind] = []; }        // an old position is not shown as if it were now
  changed(kind); return now[kind];
}
// The buses drive by the timetable from the start. An answer corrects them; without one they drive on and their page says so.
export const heard = { at: null };         // when the newest places were taken, in seconds
async function askBuses() {
  try { await buses.timetable(); } catch (error) { trouble.buses = error.message; now.buses = []; changed("buses"); return []; }
  if (told.buses && !clock.away()) { const [places] = await Promise.all([get(CITY + "/buses").catch((error) => ({ error: error.message })), askLate()]); trouble.buses = places.error ?? null; if (!places.error && !clock.away()) { buses.hearPlaces(places.list); const times = places.list.filter((one) => inside(...toMap(...one.at))).map((one) => one.when).filter(Boolean).sort((a, b) => a - b); heard.at = times.length ? times[times.length >> 1] : null; } }
  runBuses(); changed("buses"); return now.buses;
}
export const runBuses = () => (now.buses = on.buses && !clock.still() ? buses.run(cityClock()) : []);
let trainLate = {}; async function askLate() { if (clock.away() || Date.now() - lateAt < 55000) return; lateAt = Date.now(); try { const got = await late(); if (!got || clock.away()) return; buses.hearLate(got); trainLate = got.trains ?? {}; trainsAt = Date.now(); } catch { /* the last answer stays, and gets too old by itself */ } } let trainsAt = 0;
let worksWhen = 0; export const worksFrom = () => worksWhen;       // when the list was made, 0 when nobody says
async function askWorks() { if (now.works.length && Date.now() - worksAt < 900000) return now.works; worksAt = Date.now(); try { const got = await get(CITY + "/works"); if (got.error) throw new Error(got.error); worksWhen = typeof got.when === "number" ? got.when * 1000 : Date.parse(got.when ?? "") || 0; now.works = got.list.map((one) => ({ ...place(one), work: true, lines: (one.closed ?? []).map((line) => line.map((p) => toMap(...p))) })).filter((one) => inside(one.x, one.z)); trouble.works = null; } catch (error) { worksAt = 0; trouble.works = error.message; } changed("works"); return now.works; }
export function turn(kind, yes) { on[kind] = yes && has[kind]; if (on[kind]) { if (kind === "planes") planesAt = 0; if (kind === "works" && now.works.length) changed(kind); ask(kind); } else { if (kind !== "works") now[kind] = []; changed(kind); } clearInterval(timer); if (KINDS.some((one) => on[one])) timer = setInterval(() => { if (document.visibilityState === "visible") for (const one of KINDS) if (on[one]) { if (one !== "trains") ask(one); else if (told.trains) askLate(); } }, 20000); }
// Live when somebody tells it, otherwise by the timetable: { list, live }.
export async function nextAt(stop, name, at) { try { if (!told.buses || clock.away()) throw new Error("not online"); const got = await get(CITY + "/stop/" + encodeURIComponent(stop)); if (got.error) throw new Error(got.error); if (got.list.length) return { list: got.list, live: true }; } catch { /* then the timetable */ } return { list: await buses.dueAt(name, at, cityClock()), live: false }; }
// How late the trips are now: [[pattern, trip, seconds]], with the numbers of pack/transit.json. Null when nobody tells.
export async function late() { if (!has.buses || clock.away()) return null; const got = await get(CITY + "/late"); return got.error ? null : got; }
export const ago = (when) => { const s = Math.max(0, Math.round(Date.now() / 1000 - when)); return s < 90 ? s + " seconds ago" : Math.round(s / 60) + " minutes ago"; };

// ---------------------------------------------------------------- planes keep flying between two answers, straight on

function onItsWay(one) { const a = (one.way * Math.PI) / 180, [lon, lat] = one.at, [x, z] = toMap(lon + (Math.sin(a) * 0.01) / Math.cos((lat * Math.PI) / 180), lat + Math.cos(a) * 0.01), size = Math.hypot(x - one.x, z - one.z) || 1; return { ...one, plane: true, ux: (x - one.x) / size, uz: (z - one.z) / size, x0: one.x, z0: one.z }; }

// ---------------------------------------------------------------- roadworks and events: now, or within a week

const spans = (one) => (one.periods.length ? one.periods : [[one.from, one.to]]).map(([from, to]) => [Date.parse(from), to ? Date.parse(to) : Infinity]);
export const spansOf = spans;
export const isOn = (one) => spans(one).some(([from, to]) => from <= clock.when() && clock.when() < to), works = () => (clock.yearShown() !== null ? [] : now.works.filter((one) => spans(one).some(([from, to]) => to > clock.when() && from < clock.when() + 7 * 86400000)));
export const nextSpan = (one) => spans(one).filter(([, to]) => to > clock.when()).sort((a, b) => a[0] - b[0])[0] ?? null;
// The ones that are there now and lie on a line, within 30 metres.
export const worksOn = (line) => works().filter((one) => isOn(one) && [[one.x, one.z], ...one.lines.flat()].some(([x, z]) => line.some(([a, b], k) => { if (!k) return Math.hypot(a - x, b - z) < 30; const [p, q] = line[k - 1], size = (a - p) ** 2 + (b - q) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - p) * (a - p) + (z - q) * (b - q)) / size)); return Math.hypot(p + (a - p) * t - x, q + (b - q) * t - z) < 30; })));

// ---------------------------------------------------------------- trains, by the timetable, and in Groningen with how late each one is

let plan = null, clockOff = null, clockAt = 0;
// The time in the city, in seconds since midnight, and the day.
export function cityClock() {
  const t = clock.when(); if (clockOff === null || Math.abs(t - clockAt) > 60000) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: index.zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((one) => [one.type, one.value])); clockOff = Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000; clockAt = t; }
  const local = t + clockOff, days = Math.floor(local / 86400000); return { seconds: (local - days * 86400000) / 1000, day: new Date(days * 86400000).toISOString().slice(0, 10).replaceAll("-", ""), before: new Date((days - 1) * 86400000).toISOString().slice(0, 10).replaceAll("-", "") };
}
// The clock was set to another moment: what the companies said does not count there, and back at now we ask again.
export function clockMoved() { buses.forget(); trainLate = {}; trainsAt = lateAt = planesAt = 0; heard.at = null; today = null; clockOff = null; if (plan) trouble.trains = plan.days.includes(cityClock().day) ? null : "The timetable we have does not have this day."; for (const kind of KINDS) if (on[kind]) ask(kind); }
// If the timetable of the buses has the day that is shown. Null when we have not read it.
export const covered = () => buses.covers(cityClock().day);
async function loadTrains() {
  try { if (!plan) { const answer = await fetch(ROOT + "pack/trains.json"); if (!answer.ok) throw new Error("no timetable"); const got = await answer.json(); got.shapes = got.shapes.map((line) => line.map(([lon, lat, d]) => [...toMap(lon, lat), d])); await tunnels(got.shapes); plan = got; } trouble.trains = plan.days.includes(cityClock().day) ? null : "The timetable we have is too old."; } catch (error) { trouble.trains = error.message; }
  if (told.trains) await askLate(); if (on.trains) runTrains(); changed("trains"); return now.trains;
}
// In a city with a metro: the points of a line that lie in a tunnel of OpenStreetMap get a mark, and a train between two of them is under the ground.
async function tunnels(shapes) {
  if (!HERE[CITY].under) return; const answer = await fetch(ROOT + "pack/under.json"); if (!answer.ok) return;
  const pieces = (await answer.json()).flatMap((line) => line.map((p) => toMap(...p)).map((p, k, all) => [p, all[k + 1]]).slice(0, -1)), near = (x, z) => pieces.some(([[ax, az], [bx, bz]]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 15; });
  for (const line of shapes) for (let k = 0; k + 1 < line.length; k++) line[k][3] = near((line[k][0] + line[k + 1][0]) / 2, (line[k][1] + line[k + 1][1]) / 2);
}
const below = (way, d) => way[Math.max(0, way.findIndex((p) => p[2] > d) - 1)][3] === true;
export function along(way, d) { if (d < way[0][2] - 1 || d > way.at(-1)[2] + 1) return null; let a = 0, b = way.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (way[m][2] >= d) b = m; else a = m; } const [p, q] = [way[a], way[b]], t = q[2] > p[2] ? Math.max(0, Math.min(1, (d - p[2]) / (q[2] - p[2]))) : 0; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, Math.atan2(-(q[1] - p[1]), q[0] - p[0])]; }
const whereIs = (s, t) => { if (t < s[0][2] - 120 || t > s.at(-1)[3] + 90) return null; if (t <= s[0][3]) return s[0][1]; for (let k = 1; k < s.length; k++) { if (t < s[k][2]) { let q = (t - s[k - 1][3]) / Math.max(1, s[k][2] - s[k - 1][3]); q = q * q * (3 - 2 * q) * 0.35 + q * 0.65; return s[k - 1][1] + (s[k][1] - s[k - 1][1]) * q; } if (t <= s[k][3]) return s[k][1]; } return s.at(-1)[1]; };
let today = null, running = [];
// Called for every picture. The trains of yesterday count too: one that left before midnight still rides.
export function runTrains() {
  if (!on.trains || !plan || clock.still()) return (now.trains = []); const { seconds, day, before } = cityClock();
  if (today !== day) { today = day; const a = plan.days.indexOf(day), b = plan.days.indexOf(before); running = []; plan.trips.forEach((one, n) => { if (a >= 0 && one.d.includes(a)) running.push({ one, shift: 0, id: n + "/0" }); if (b >= 0 && one.d.includes(b)) running.push({ one, shift: 86400, id: n + "/1" }); }); }
  const fresh = Date.now() - trainsAt < 900000, list = []; for (const each of running) { const { one, shift, id } = each, behind = fresh && !shift ? trainLate[one.no] : undefined; if (behind === null) continue; const goal = behind ?? 0; each.shown = each.shown === undefined || Math.abs(goal - each.shown) > 240 ? goal : each.shown + (goal - each.shown) * 0.01; const late = shift - each.shown, d = whereIs(one.s, seconds + late); if (d === null) continue; const way = plan.shapes[one.sh], p = along(way, d); if (!p || !inside(p[0], p[1])) continue; list.push({ train: true, id, x: p[0], z: p[1], d, way, down: below(way, d), trip: one, late, behind: behind ?? null, name: one.r + " to " + one.to }); } return (now.trains = list);
}
export const trainStops = (one) => { const t = cityClock().seconds + one.late; return one.trip.s.filter((s) => s[2] >= t - 30).map((s) => [s[0], s[2] - t, s[4]]); };

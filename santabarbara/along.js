// What lies along your way, and which of it fits: three choices on top, then the rest. No screen and no map in here, so that it can be tested alone.
import { openThen } from "./trip.js";

export const REACH = 900, WIDER = 3000;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// How far a place is from the lines of one piece of the way.
function offLine(lines, x, z) {
  let least = Infinity;
  for (const line of lines) for (let k = 1; k < line.length; k++) {
    const [a, b] = line[k - 1], dx = line[k][0] - a, dz = line[k][1] - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))), off = Math.hypot(a + dx * t - x, b + dz * t - z);
    if (off < least) least = off;
  }
  return least;
}
// feet: for each piece of the way the lines that you go yourself; list: the start, the stops and the end. Gives [{ p, leg, off }], without what is in the trip already and without the same thing twice.
export function nearWay(places, feet, list, reach = REACH) {
  const boxes = feet.map((lines) => { const all = lines.flat(); return all.length ? [Math.min(...all.map((p) => p[0])) - reach, Math.min(...all.map((p) => p[1])) - reach, Math.max(...all.map((p) => p[0])) + reach, Math.max(...all.map((p) => p[1])) + reach] : null; }), found = [];
  for (const p of places) {
    if (list.some((s) => !s.via && flat(s, p) < 15)) continue; let off = Infinity, leg = 0;
    feet.forEach((lines, k) => { const box = boxes[k]; if (!box || p.x < box[0] || p.z < box[1] || p.x > box[2] || p.z > box[3]) return; const d = offLine(lines, p.x, p.z); if (d < off) { off = d; leg = k; } });
    if (off < reach) found.push({ p, leg, off });
  }
  const kept = []; for (const one of found.sort((a, b) => a.off - b.off)) if (!kept.some((k) => flat(k.p, one.p) < 25 && (k.p.name ?? "") === (one.p.name ?? ""))) kept.push(one);
  return kept;
}
// The ones worth working out exactly: close to the line, close to where you start, and close to the end.
export function worthIt(near, list, most = 18) {
  const [start, end] = [list[0], list.at(-1)], last = list.length - 2, out = new Map(), add = (one, leg) => { const key = near.indexOf(one) + "/" + leg; if (!out.has(key)) out.set(key, { ...one, leg }); }, some = Math.ceil(most / 3);
  const first = [...near].sort((a, b) => flat(a.p, start) - flat(b.p, start)), late = [...near].sort((a, b) => flat(a.p, end) - flat(b.p, end));
  for (let k = 0; k < most && out.size < most; k++) { if (near[k]) add(near[k], near[k].leg); if (k < some && first[k]) add(first[k], first[k].leg); if (k < some && late[k]) add(late[k], late[k].leg); }
  if (last > 0) { for (const one of first.slice(0, 2)) if (one.leg) add(one, 0); for (const one of late.slice(0, 2)) if (one.leg !== last) add(one, last); }
  return [...out.values()];
}

// Open when you get there? open, unknown, soon (it closes soon after) or closed, and what to say. openAt(place, date) answers like openNow.
export function stateOf(p, comes, goes, openAt) {
  if (p.k === "toilet") return p.open || p.t?.access === "yes" ? { state: "open", text: "Open to everyone" } : { state: "unknown", text: "Check first" };
  if (p.hours) { const now = openAt(p, comes); if (now) { const said = openThen(() => now, comes, goes); return { state: !now.open ? "closed" : said.bad ? "soon" : "open", text: said.text }; } }
  return typeof p.n === "number" ? { state: "unknown", text: "Hours not known" } : { state: "open", text: "" };
}
const LOWER = { open: 0, unknown: 1.5, soon: 3, closed: 10 };

// What people mostly want first. Only the order follows from it, never the names.
export const FIRST = { toilet: "now", water: "now", food: "least", coffee: "least", shop: "end", groceries: "end" };
const WHY = { now: "First, because you get there soonest.", least: "First, because it adds the least to your route.", end: "First, because then you do not have to carry it far." };
export const NAMES = { now: "Now", least: "Shortest detour", end: "On arrival" };
// all: [{ p, seconds, metres, comes, state, toEnd }]. Gives { picks: [{ one, names, why }], rest }. A place that wins twice is shown once, with both names.
export function choose(all, subject) {
  // One place can be worked out for two pieces of the way: the one that costs less counts, except for the choice where the other one won.
  const good = all.filter((one) => one.state !== "closed"), from = good.length ? good : all; if (!from.length) return { picks: [], rest: [] };
  const best = (value) => from.reduce((a, b) => (value(b) < value(a) ? b : a)), won = { now: best((one) => +one.comes), least: best((one) => one.seconds + one.metres / 1000), end: best((one) => one.toEnd) }, picks = [];
  for (const name of ["now", "least", "end"]) { const one = won[name], old = picks.find((pick) => pick.one.p === one.p); if (old) { old.names.push(name); if (one.seconds < old.one.seconds) old.one = one; } else picks.push({ one, names: [name] }); }
  const wanted = FIRST[subject] ?? "least", rank = (pick) => (pick.names.includes(wanted) ? 0 : 1) + LOWER[pick.one.state], usual = picks.find((pick) => pick.names.includes(wanted)); picks.sort((a, b) => rank(a) - rank(b));
  const top = picks[0]; if (picks.length > 1) top.why = top === usual ? WHY[wanted] : top.one.state === "open" ? (usual.one.state === "unknown" ? "First, because it is known to be open then." : "First, because it stays open longer.") : null;
  const cheap = new Map(); for (const one of all) { const old = cheap.get(one.p); if (!old || one.seconds < old.seconds) cheap.set(one.p, one); }
  return { picks, rest: [...cheap.values()].filter((one) => !picks.some((pick) => pick.one.p === one.p)).sort((a, b) => LOWER[a.state] - LOWER[b.state] || a.seconds - b.seconds) };
}

// Before you ask: at most three things right beside the way, each of another kind. groups: [[subject, places], …], the ones that fit you best first.
export function ideas(groups, feet, list) {
  const out = [], [start, end] = [list[0], list.at(-1)];
  for (const [subject, places] of groups) { if (out.length > 2) break; const one = nearWay(places, feet, list, 130).filter(({ p }) => flat(p, start) > 90 && flat(p, end) > 60 && !out.some((o) => flat(o.p, p) < 60)).sort((a, b) => a.off - (a.p.p ?? 0.5) * 60 - (b.off - (b.p.p ?? 0.5) * 60))[0]; if (one) out.push({ ...one, subject }); }
  return out;
}

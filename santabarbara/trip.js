// One trip: where it starts, where you stop, where it ends, and when. No screen and no map in here, so that it can be tested alone.
// Every change can be undone. The trip is kept in this browser and never sent.
//
// A stop is { x, z, name, stay, via, had }: stay in minutes; via is a point you only pass, from pulling the line; had means you were there;
// check is the key of something to check there (checking.js).

const MOST_UNDO = 40, copy = (one) => JSON.parse(JSON.stringify(one)), away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const spotOf = (one, name = one.name) => ({ x: Math.round(one.x * 10) / 10, z: Math.round(one.z * 10) / 10, name: String(name ?? "this spot").slice(0, 90), ...(one.hours ? { hours: one.hours } : {}), ...(one.stay ? { stay: one.stay } : {}), ...(one.via ? { via: true } : {}), ...(one.had ? { had: true } : {}), ...(one.me ? { me: true } : {}), ...(one.check ? { check: String(one.check).slice(0, 160) } : {}) });
// What comes out of storage is checked: only what a trip needs, only sensible numbers.
export function tidy(one, inside = () => true) {
  if (!one || !Array.isArray(one.stops)) return null; const stops = one.stops.filter((s) => s && Number.isFinite(s.x) && Number.isFinite(s.z) && inside(s.x, s.z)).slice(0, 40).map((s) => spotOf(s)); if (!stops.length || (stops.length < 2 && !one.lacks)) return null;
  for (const s of stops) if (s.stay !== undefined) s.stay = Math.max(0, Math.min(600, Math.round(+s.stay || 0)));
  const when = one.when?.kind === "leave" || one.when?.kind === "there" ? { kind: one.when.kind, at: String(one.when.at) } : { kind: "now" }; if (when.at && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(when.at)) return null;
  return { stops, when, by: one.by === "transit" || one.by === "less" ? one.by : "ride", bike: one.bike === "take" ? "take" : one.bike === "park" ? "park" : null, ...(stops.length < 2 ? { lacks: one.lacks === "start" ? "start" : "end" } : {}), ...(Number.isFinite(one.from?.x) && Number.isFinite(one.from?.z) ? { from: { x: one.from.x, z: one.from.z, name: "where you are" } } : {}) };
}

// secondsOf(a, b): how long from one point to the other, with your wishes; Infinity when there is no way.
export function makeTrip({ secondsOf, save = () => {}, changed = () => {} }) {
  const undo = []; let now = null;
  const book = {
    get now() { return now; }, get canUndo() { return undo.length > 0; }, get lastChange() { return undo.at(-1)?.what ?? null; },
    // Everything that changes the trip goes through here.
    change(what, act) { undo.push({ what, was: now ? copy(clean(now)) : null }); if (undo.length > MOST_UNDO) undo.shift(); const next = act(now); if (next !== undefined) now = next; settle(what); return now; },
    undo() { const last = undo.pop(); if (!last) return null; now = last.was; settle("undo", last.what); return last.what; },
    open(stored) { now = stored; undo.length = 0; settle("open"); }, seal() { undo.length = 0; }, touch() { save(now ? clean(now) : null); },
    // Without a trip this makes one. During a trip it changes the end, and the stops stay.
    takeMe(one, from) { return book.change(now ? "the end" : "a new trip", () => { const end = spotOf(one); if (!now) return { stops: from ? [spotOf(from), end] : [end], when: { kind: "now" }, by: "ride", bike: null, ...(from ? {} : { lacks: "start" }) }; if (now.lacks === "end") { now.stops.push(end); delete now.lacks; } else if (now.lacks === "start") { now.stops = from ? [spotOf(from), end] : [end]; if (from) delete now.lacks; } else { const old = now.stops.length - 1; dropVias(old - 1); now.stops[now.stops.length - 1] = end; } unhad(now.stops.length - 1); }); },
    startAt(one) { return book.change("the start", () => { const start = spotOf(one); if (!now) return { stops: [start], when: { kind: "now" }, by: "ride", bike: null, lacks: "end" }; if (now.lacks === "end") now.stops = [start]; else if (now.lacks === "start") { now.stops.unshift(start); delete now.lacks; } else { dropVias(0); now.stops[0] = start; } delete now.from; for (const s of now.stops) delete s.had; }); },
    // Where a new stop costs the least time: [place in the list, seconds more]. Looks at two pieces closely, the others lie further off.
    cheapest(one) {
      if (!now || now.stops.length < 2) return [1, 0]; const list = pending(now), some = []; for (let k = 1; k < list.length; k++) some.push([away(list[k - 1], one) + away(one, list[k]) - away(list[k - 1], list[k]), k]); some.sort((a, b) => a[0] - b[0]); let best = [some[0][1], Infinity];
      for (const [, k] of some.slice(0, 2)) { const more = secondsOf(list[k - 1], one) + secondsOf(one, list[k]) - secondsOf(list[k - 1], list[k]); if (more < best[1]) best = [k, Math.max(0, more)]; } return [now.stops.indexOf(list[best[0]]), best[1]];
    },
    stopAt(one, at = null) { const [place] = at === null ? book.cheapest(one) : [at]; return book.change("a stop", () => { if (now.lacks) { now.stops.push(spotOf(one)); delete now.lacks; return; } now.stops.splice(Math.max(1, Math.min(now.stops.length - 1, place)), 0, spotOf(one)); }); },
    // Pulling the line: a point to pass, without stopping. from is the stop, or the point, where that piece of the line begins.
    pass(from, one) { return book.change("the way", () => { now.stops.splice(from + 1, 0, { ...spotOf(one, "your own way"), via: true }); }); },
    moveTo(k, one) { return book.change("the way", () => { now.stops[k] = { ...now.stops[k], x: one.x, z: one.z }; }); },
    // Moving a stop takes the pulled points of the pieces it leaves with it, because they belonged to that piece.
    move(from, to) { if (from === to || !now.stops[from] || !now.stops[to]) return now; return book.change("the order", () => { const real = now.stops.filter((s) => !s.via), one = now.stops[from], place = now.stops[to]; if (one.via || place.via) return; const k = real.indexOf(place); real.splice(real.indexOf(one), 1); real.splice(k, 0, one); now.stops = real; }); },
    remove(k) { return book.change(now.stops[k].via ? "the way" : "a stop", () => { if (now.stops[k].via) { now.stops.splice(k, 1); return; } if (real(now).length <= 2) return null; const one = now.stops[k]; let a = k, b = k; while (now.stops[a - 1]?.via) a--; while (now.stops[b + 1]?.via) b++; now.stops = now.stops.filter((s, n) => s !== one && !(n >= a && n <= b)); }); },
    stay(k, minutes) { return book.change("how long you stay", () => { now.stops[k].stay = Math.max(0, Math.min(600, Math.round(minutes))); }); },
    turn() { return book.change("the direction", () => { now.stops = now.stops.filter((s) => !s.via).reverse(); delete now.from; for (const s of now.stops) delete s.had; }); },
    set(what, values) { return book.change(what, () => { Object.assign(now, values); }); },
    best() { const order = bestOrder(real(now), secondsOf); return book.change("the order", () => { now.stops = order; }); },
    clear() { return book.change("the whole trip", () => null); },
  };
  const clean = ({ stops, when, by, bike, lacks, from }) => ({ stops: stops.map((s) => spotOf(s)), when, by, bike, ...(lacks ? { lacks } : {}), ...(from ? { from } : {}) });
  const settle = (what, undone) => { if (now) now.name = now.stops.at(-1).name; save(now ? clean(now) : null); changed(what, undone); };
  // The pulled points between stop k and the next one.
  const dropVias = (k) => { while (k >= 0 && now.stops[k]?.via) k--; while (now.stops[k + 1]?.via) now.stops.splice(k + 1, 1); }, unhad = (k) => { delete now.stops[k].had; };
  return book;
}
export const real = (trip) => trip.stops.filter((s) => !s.via);
// What is still to do: from where you are, or the start, to every stop you did not have yet.
export const pending = (trip) => { const start = trip.from ?? trip.stops[0]; return [start, ...trip.stops.slice(1).filter((s) => !s.had)]; };
// The start and the end stay. Up to 7 stops every order is tried; with more, each goes where it costs least and then pairs are swapped.
export function bestOrder(stops, secondsOf) {
  if (stops.length < 4) return stops; const n = stops.length, known = new Map(), cost = (a, b) => { const key = a * 100 + b; if (!known.has(key)) known.set(key, secondsOf(stops[a], stops[b])); return known.get(key); }, whole = (list) => list.reduce((s, b, k) => s + (k ? cost(list[k - 1], b) : 0), 0), middle = Array.from({ length: n - 2 }, (_, k) => k + 1);
  if (middle.length <= 7) { let best = [0, ...middle, n - 1], least = whole(best); const go = (at, left, sum, list) => { if (sum >= least - 1) return; if (!left.length) { const all = sum + cost(at, n - 1); if (all < least - 1) { least = all; best = [...list, n - 1]; } return; } for (const k of left) go(k, left.filter((q) => q !== k), sum + cost(at, k), [...list, k]); }; go(0, middle, 0, [0]); return best.map((k) => stops[k]); }
  let list = [0, n - 1]; for (const k of middle) { let at = 1, least = Infinity; for (let q = 1; q < list.length; q++) { const more = cost(list[q - 1], k) + cost(k, list[q]) - cost(list[q - 1], list[q]); if (more < least) { least = more; at = q; } } list.splice(at, 0, k); }
  for (let again = true, turns = 0; again && turns < 12; turns++) { again = false; for (let a = 1; a < n - 2; a++) for (let b = a + 1; b < n - 1; b++) { const other = [...list.slice(0, a), ...list.slice(a, b + 1).reverse(), ...list.slice(b + 1)]; if (whole(other) < whole(list) - 1) { list = other; again = true; } } } return list.map((k) => stops[k]);
}

// ================================================================ time. Dates here hold the clock of the city, wherever you look from

export const readTime = (text) => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(text ?? ""); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; };
export const writeTime = (d) => { const two = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes()); };
export const later = (d, seconds) => new Date(d.getTime() + seconds * 1000);
// A first guess of how long somebody stays, in minutes. Everybody can change it.
const STAY = { restaurant: 60, cafe: 30, bar: 60, pub: 60, fast_food: 20, ice_cream: 10, bakery: 5, supermarket: 15, convenience: 5, museum: 75, stage: 120, library: 30, landmark: 5, art: 5, memorial: 5, view: 10, beach: 45, park: 20, playground: 30, market: 20, toilet: 5, water: 2, repair: 10, story: 5, spot: 30, skatepark: 45, shop: 15 };
export const firstStay = (one) => (one.check ? 2 : null) ?? STAY[one.kind === "park" ? "skatepark" : one.kind] ?? (one.story ? STAY.story : one.kind ? STAY.spot : one.k === "shop" ? STAY[one.t] ?? STAY.shop : typeof one.t === "string" && STAY[one.t] ? STAY[one.t] : STAY[one.k]) ?? 0;
// legs: seconds for each piece between two points of pending(). Gives when you come and go at each of them.
export function clockOf(trip, list, legs, now) {
  const stays = list.map((s, k) => (k && k < list.length - 1 && !s.via ? (s.stay ?? 0) * 60 : 0)), whole = legs.reduce((a, b) => a + b, 0) + stays.reduce((a, b) => a + b, 0), asked = readTime(trip.when.at), leave = trip.when.kind === "there" && asked ? later(asked, -whole) : trip.when.kind === "leave" && asked ? asked : now;
  let t = leave; const at = [{ comes: leave, goes: leave }]; legs.forEach((seconds, k) => { const comes = later(t, seconds); t = later(comes, stays[k + 1]); at.push({ comes, goes: t }); }); if (trip.when.kind === "there" && asked) at.at(-1).comes = asked; return { leave, there: at.at(-1).comes, at, whole, late: leave < later(now, -90) };
}
// openAt(date) answers like openNow: { open, until, from } or null. What to say about a place at the time you come.
export function openThen(openAt, comes, goes) {
  const then = openAt(comes); if (!then) return null; if (!then.open) return { bad: true, text: "Closed when you get there" + (then.from ? ", opens at " + then.from : "") };
  if (!then.until) return { bad: false, text: "Open when you get there" }; const [h, m] = then.until.split(":").map(Number), left = ((h * 60 + m - comes.getHours() * 60 - comes.getMinutes() + 1440) % 1440) || 1440, stay = Math.round((goes - comes) / 60000);
  return left <= Math.max(20, stay) ? { bad: true, text: "Closes " + left + " min after you get there" } : { bad: false, text: "Open until " + then.until };
}

// ================================================================ following a line while you ride

export const measure = (line) => { const at = [0]; for (let k = 1; k < line.length; k++) at.push(at[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])); return at; };
// The closest point of a line. With last it prefers the piece just after where you were, because a way can cross itself.
export function beside(line, at, x, z, last = null) { let best = { off: Infinity, d: 0, score: Infinity, k: 1 }; for (let k = 1; k < line.length; k++) { const [a, b] = line[k - 1], dx = line[k][0] - a, dz = line[k][1] - b, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l)), off = Math.hypot(x - a - dx * t, z - b - dz * t), d = at[k - 1] + Math.sqrt(l) * t, score = off + (last === null ? 0 : Math.min(120, (d < last ? last - d : (d - last) * 0.5) * 0.08)); if (score < best.score) best = { off, d, score, k }; } return best; }
// Is somebody still on the way? A jump of the GPS, a weak signal, standing still and a stop you are at are not leaving it.
export class Follower {
  constructor() { this.restart(); }
  // d: how far along you probably are. A way that passes the same spot twice would otherwise begin at the wrong one.
  restart(d = 0) { this.d = d; this.last = null; this.odd = null; this.gone = null; this.path = []; }
  // fix: { x, z, accuracy, t } with t in milliseconds. way: { line, at }. Gives { state, d, off, heading }: on, off, weak, still or away. Only "away" asks for a new way.
  feed(fix, way, near = null) {
    if (fix.accuracy > 45) return this.says("weak"); const { last } = this;
    if (last) { const step = Math.hypot(fix.x - last.x, fix.z - last.z), room = Math.max(60, ((fix.t - last.t) / 1000) * 25); if (step > room) { const again = this.odd && Math.hypot(fix.x - this.odd.x, fix.z - this.odd.z) < 45; this.odd = { x: fix.x, z: fix.z, n: again ? this.odd.n + 1 : 1 }; if (this.odd.n < 4) return this.says("weak"); this.path = []; this.gone = null; } }
    this.odd = null; this.last = fix; this.path.push(fix); while (this.path.length > 2 && fix.t - this.path[0].t > 15000) this.path.shift(); const from = this.path.find((p) => Math.hypot(p.x - fix.x, p.z - fix.z) < 40) ?? this.path[0], gone = Math.hypot(fix.x - from.x, fix.z - from.z); if (gone > 8) this.heading = [(fix.x - from.x) / gone, (fix.z - from.z) / gone];
    const here = beside(way.line, way.at, fix.x, fix.z, this.d); this.off = here.off;
    if (here.off <= 32 + Math.min(20, (fix.accuracy ?? 10) * 0.5)) { this.d = here.d; this.gone = null; return this.says("on"); }
    if (near && Math.hypot(fix.x - near.x, fix.z - near.z) < 90) { this.gone = null; return this.says("still"); }
    this.gone ??= { x: fix.x, z: fix.z, t: fix.t, n: 0 }; this.gone.n++; const far = Math.hypot(fix.x - this.gone.x, fix.z - this.gone.z); if (this.path.length > 3 && fix.t - this.path[0].t > 11000 && Math.hypot(fix.x - this.path[0].x, fix.z - this.path[0].z) < 9) return this.says("still");
    return this.says(this.gone.n >= 4 && fix.t - this.gone.t >= 4000 && far >= 25 ? "away" : "off");
  }
  says(state) { return { state, d: this.d, off: this.off ?? 0, heading: this.heading ?? null }; }
}
// Does a line begin by going back where you came from?
export function turnsBack(line, heading) { if (!heading || line.length < 2) return false; const at = measure(line), end = Math.min(35, at.at(-1)); let k = 1; while (k < line.length - 1 && at[k] < end) k++; const dx = line[k][0] - line[0][0], dz = line[k][1] - line[0][1], l = Math.hypot(dx, dz) || 1; return (dx * heading[0] + dz * heading[1]) / l < -0.5; }

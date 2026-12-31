// One line of time, from a day to the years: what you plan, which events you go to, what the city does, and where all of it is.
// The day that you pick is the day that the map shows (time.js), so there is one place for time. What you want to see is in kinds.js.
// Plans stay in this browser. They are not in Share (sharing.js), not in what you write about the app, and nothing is sent.
//   atlas-plans: [{ id, name, date, time, until, note, place: { name, at: [lng, lat], city } or null, changed }]   time and until can be empty
//   atlas-going: [{ id, city, name, at, place, from, until, allday, link }]   how the event was when you said that you go, for when it leaves the list
// Days and hours are those of the city. What is over is counted from the real now, also when the map shows another time.
import { goal, clamp, small } from "./engine.js";
import * as store from "./app/js/store.js";
import * as you from "./app/js/guide/you.js";
import * as events from "./events.js";
import * as clock from "./clock.js";
import * as timing from "./time.js";
import * as kinds from "./kinds.js";
import * as live from "./live.js";
import * as coming from "./coming.js";
import * as journey from "./journey.js";
import { CITY, CITIES, index, toMap, toEarth, inside, lines } from "./world.js";

export const YOURS = "#2a2cff";
const DATE = /^\d{4}-\d\d-\d\d$/, HOUR = /^\d\d:\d\d$/, two = (n) => String(n).padStart(2, "0"), text = (s, n) => String(s ?? "").trim().slice(0, n);
let ui = null, turn = 0;

// ---------------------------------------------------------------- days, written as 2027-01-09

const iso = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()), noon = (date) => new Date(date + "T12:00");
const shift = (date, n) => { const d = noon(date); d.setDate(d.getDate() + n); return iso(d); };
const stamp = () => { const d = clock.cityTime(Date.now()); return iso(d) + "T" + two(d.getHours()) + ":" + two(d.getMinutes()); }, today = () => stamp().slice(0, 10);
const words = (date, about) => noon(date).toLocaleDateString("en-GB", about), dayWord = (date) => (date === today() ? "Today" : date === shift(today(), 1) ? "Tomorrow" : words(date, { weekday: "long", day: "numeric", month: "long", ...(date.slice(0, 4) === today().slice(0, 4) ? {} : { year: "numeric" }) }));
const minutesOf = (hour) => +hour.slice(0, 2) * 60 + +hour.slice(3), hourOf = (m) => two(Math.floor(m / 60)) + ":" + two(m % 60), short = (date) => words(date, { weekday: "short", day: "numeric", month: "short" });
// The day that the map shows, and going to another one. Today is now.
const shownDay = () => iso(clock.cityTime()), dateOf = (date) => { const d = noon(date); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
export function goDay(date, hour = "") { if (hour) timing.setHour(dateOf(date), minutesOf(hour)); else if (date === today()) timing.toNow(); else if (date !== shownDay() || clock.yearShown() !== null) timing.setDate(dateOf(date)); }

// ---------------------------------------------------------------- what is kept

const placeOf = (one) => (Array.isArray(one?.at) && one.at.length === 2 && one.at.every(Number.isFinite) && CITIES[one.city] ? { name: text(one.name, 120) || "A place", at: one.at, city: one.city } : null);
// From storage or from a copy: only what we know how to show.
function tidy(one) {
  if (!one || !text(one.id, 60) || !text(one.name, 80) || !DATE.test(one.date) || Number.isNaN(+noon(one.date))) return null; const time = HOUR.test(one.time) ? one.time : "";
  return { id: text(one.id, 60), name: text(one.name, 80), date: one.date, time, until: time && HOUR.test(one.until) && one.until > time ? one.until : "", note: text(one.note, 600), place: placeOf(one.place), changed: Number.isFinite(one.changed) ? one.changed : 0 };
}
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
const tidyGoing = (one) => (one && text(one.id, 60) && text(one.name, 80) && CITIES[one.city] && TIME.test(one.from) && Array.isArray(one.at) && one.at.length === 2 && one.at.every(Number.isFinite) ? { id: text(one.id, 60), city: one.city, name: text(one.name, 80), at: one.at, place: text(one.place, 120), from: one.from, until: TIME.test(one.until) ? one.until : "", allday: !!one.allday, link: /^https?:\/\//.test(one.link) ? text(one.link, 300) : "" } : null);
await store.ready();
let plans = [].concat(store.read("atlas-plans", [])).map(tidy).filter(Boolean), going = [].concat(store.read("atlas-going", [])).map(tidyGoing).filter(Boolean);
const save = () => { store.keep("atlas-plans", plans); store.keep("atlas-going", going); navigator.storage?.persist?.().catch(() => {}); };
export const list = () => plans, goes = (id) => going.some((one) => one.id === id);

// ---------------------------------------------------------------- everything as one kind of thing

const spot = (at, city) => { if (!at || city !== CITY) return {}; const [x, z] = toMap(...at); return inside(x, z) ? { x, z, here: true } : {}; };
const ofPlan = (one) => ({ plan: one.id, kind: "yours", mine: true, name: one.name, date: one.date, last: one.date, time: one.time, until: one.until, where: one.place?.name ?? "", city: one.place?.city ?? null, colour: YOURS, ...spot(one.place?.at, one.place?.city) });
const ofEvent = (one, more = {}) => ({ event: one.id, kind: one.own ? "yours" : one.kind ?? "other", mine: !!one.own, series: one.series, every: one.every, name: one.name, date: one.from.slice(0, 10), last: (one.until || one.from).slice(0, 10), time: one.allday ? "" : one.from.slice(11), until: one.allday || !one.until || one.until.slice(0, 10) !== one.from.slice(0, 10) ? "" : one.until.slice(11), allday: one.allday, where: one.place, city: one.city, off: one.off, own: one.own, colour: one.own ? YOURS : kinds.colourOf(one.kind), ...spot(one.at, one.city), ...more });
const goingNow = () => going.map((one) => { const now = one.city === CITY ? events.every().find((each) => each.id === one.id) : null; return ofEvent(now ?? one, { going: true, mine: true, lost: one.city === CITY && !now }); });
const yours = () => [...plans.map(ofPlan), ...goingNow(), ...events.own().filter((one) => !goes(one.id)).map((one) => ofEvent({ ...one, own: true }))];
// A journey that you made: on its day it is there too.
const ridden = () => ui.rides().map((one) => { const d = clock.cityTime(one.started); return { ride: one.id, kind: "yours", mine: true, name: one.name || "Your journey", date: iso(d), last: iso(d), time: two(d.getHours()) + ":" + two(d.getMinutes()), until: "", where: one.says, city: null, colour: YOURS }; });
const mineAll = () => [...yours(), ...ridden()].filter(kinds.shows), city = () => { const had = new Set(going.map((one) => one.id)); return events.every().filter((one) => !one.own && !had.has(one.id)).map((one) => ofEvent(one)).filter(kinds.shows); };
// Something that lasts for days is a bar in the month, and not a dot on every day.
const lasts = (one) => (noon(one.last) - noon(one.date)) / 86400000 >= 3;
const inOrder = (a, b) => (a.date + (a.time || "00:00") + a.name < b.date + (b.time || "00:00") + b.name ? -1 : 1), on = (date) => (one) => one.date <= date && one.last >= date;
const past = (one, now = stamp()) => one.last + "T" + (one.last === one.date ? one.until || (one.time && one.plan ? hourOf(Math.min(1439, minutesOf(one.time) + 60)) : "23:59") : "23:59") < now;
const cityWord = (one) => (one.city && one.city !== CITY ? "in " + CITIES[one.city] : "");
const saysOf = (one) => [one.off ? "Called off" : null, one.until ? "until " + one.until : one.last > one.date ? "until " + short(one.last) : null, one.where || (one.plan ? "no place yet" : null), cityWord(one), one.lost ? "not in our list any more" : null].filter(Boolean).join(", ");
export const search = () => plans.filter((one) => one.date >= today()).map((one) => ({ name: one.name, says: "Your plan. " + dayWord(one.date) + (one.time ? ", " + one.time : ""), go: () => ui.open({ kind: "plan", id: one.id }) }));

// ---------------------------------------------------------------- closed roads and building, out of the lists that the map already has

let asked = false; const known = { closures: () => live.has.works, building: () => coming.has };
// The list of closed roads is asked for once, when you want to see it.
function closures() { if (!live.has.works) return []; if (!live.now.works.length) { if (!asked) { asked = true; live.ask("works").then(() => { if (PAGES.has(ui.page()?.kind)) ui.render(); }); } return []; }
  return live.now.works.filter((one) => one.x !== undefined).map((one) => { const span = live.spansOf(one).filter(([, to]) => to > Date.now()).sort((a, b) => a[0] - b[0])[0]; if (!span) return null; const d = clock.cityTime(span[0]), end = span[1] === Infinity ? null : clock.cityTime(span[1]); return { ...one, thing: one, kind: "closures", name: ui.workName(one), spans: live.spansOf(one), date: iso(d), last: end ? iso(end) : "9999-12-31", when: ui.workWhen(one), where: one.says[0] ?? "", colour: kinds.colourOf("closures"), here: true }; }).filter(Boolean); }
const building = () => coming.places().map((one) => ({ ...one, thing: one, kind: "building", when: one.what, where: "", colour: kinds.colourOf("building"), here: true }));
const PAGES = new Set(["day", "agenda"]), closedOn = (date) => { const [y, m, d] = date.split("-").map(Number), from = clock.momentOf(y, m - 1, d, 0), to = from + 86400000; return (one) => one.spans.some(([a, b]) => a < to && b > from); };
const thingRow = (one) => ui.h("div", { class: "card", style: "--c:" + one.colour }, ui.h("button", { class: "what", onclick: () => ui.show(one.thing.works || one.kind === "closures" ? { ...one.thing, name: one.name } : one.thing) }, ui.h("b", {}, one.name), one.kind === "closures" ? ui.h("small", {}, ui.near(one.x, one.z)) : null, ui.h("small", {}, one.when), one.where ? ui.h("small", {}, one.where) : null));
// The closest ones first, and a few at a time.
function things(page, title, all, note) {
  if (!all.length) return null; const { h } = ui, key = "more-" + title, many = page[key] ?? 6, near = all.map((one) => [ui.far(one), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one);
  return h("section", {}, h("h2", {}, title + " (" + all.length + ")"), h("p", { class: "soft" }, note), near.slice(0, many).map(thingRow), near.length > many ? h("button", { class: "chip in", onclick: () => { page[key] = many + 20; ui.render(); } }, "Show more") : null);
}
const countAll = () => { const now = stamp(), some = {}, seen = new Set(); for (const one of events.every().filter((each) => !each.own && !each.off)) { if (past(ofEvent(one), now)) continue; const key = one.series || one.id; if (seen.has(key)) continue; seen.add(key); some[one.kind] = (some[one.kind] ?? 0) + 1; }
  const closed = closures().length; return { ...some, yours: yours().filter((one) => !past(one, now)).length, closures: closed + (some.closures ?? 0) || (known.closures() ? 0 : null), building: (some.building ?? 0) + coming.places().length || (known.building() ? 0 : null), volunteering: some.volunteering ?? null, market: some.market ?? null, culture: some.culture ?? null, sport: some.sport ?? null }; };
const choose = (page, open) => kinds.part(ui, page, countAll(), open);

// ---------------------------------------------------------------- going, or not

function setGoing(id, yes) {
  const was = going; if (yes) { const one = events.every().find((each) => each.id === id); if (!one || goes(id)) return; going = [...going, tidyGoing(one)].filter(Boolean); } else going = going.filter((one) => one.id !== id);
  save(); ui.render(); ui.say(yes ? "It is in your day. Only you see that." : "Taken out of your day.", ["Undo", () => { going = was; save(); ui.render(); }]);
}
const goButton = (id, wide) => ui.h("button", { class: (wide ? "wide " : "") + "going", "aria-pressed": String(goes(id)), onclick: () => setGoing(id, !goes(id)) }, goes(id) ? "Going" : "I’m going");
events.extraIs((one) => (one.own || one.off || ["closures", "building"].includes(one.kind) || events.isOver(one, stamp()) && !goes(one.id) ? null : ui.h("div", { class: "row" }, goButton(one.id, true), goes(one.id) ? ui.h("button", { class: "quiet", onclick: () => ui.open({ kind: "day", date: one.from.slice(0, 10) < today() ? today() : one.from.slice(0, 10) }) }, "See that day") : null)));

// ---------------------------------------------------------------- one day

const openIt = (one) => (one.ride ? ui.open({ kind: "ride", id: one.ride }) : one.here && !one.lost ? ui.show(one) : one.plan ? ui.open({ kind: "plan", id: one.plan }) : one.city === CITY && !one.lost ? ui.open({ kind: "event", id: one.event }) : null);
// From a day you also go to its hour, so that you see how light it is and what is open then.
const openThen = (one) => { if (one.time && !one.ride && one.date + "T" + one.time > stamp()) goDay(one.date, one.time); openIt(one); };
// With a time in the future the route is made so that you are there on time.
function take(one) { const at = one.date + "T" + one.time; ui.takeMe({ x: one.x, z: one.z, name: one.where || one.name }); if (one.time && at > stamp() && journey.trip) { journey.book.set("the time", { when: { kind: "there", at } }); ui.render(); } }
const pinsOf = (some) => some.filter((one) => one.here && !one.off).map((one) => ({ ...one, hour: one.time || "All day" }));
function fly(some) { const at = some.filter((one) => one.here && !one.off); if (!at.length) return; const xs = at.map((one) => one.x), zs = at.map((one) => one.z), mid = (v) => (Math.min(...v) + Math.max(...v)) / 2, x = mid(xs), z = mid(zs), room = small ? 1.9 : 1.15; journey.fit(at.map((one) => [x + (one.x - x) * room, z + (one.z - z) * room]), 900, 0.24); }

const BY = { skate: "by board", bike: "by bike", walk: "on foot" };
// How long it takes from one thing to the next, with the planner of the routes. It thinks a moment, so the page is there first.
function between(some, out) {
  forget(); const mine = turn, drawn = [], todo = []; const at = some.filter((one) => one.here && !one.off && one.time);
  for (let k = 1; k < at.length; k++) if (Math.hypot(at[k].x - at[k - 1].x, at[k].z - at[k - 1].z) > 40) todo.push([at[k - 1], at[k]]);
  const next = () => { if (mine !== turn) return; const pair = todo.shift(); if (!pair) return; const [a, b] = pair, leg = journey.legOf(a, b), box = out.get(b);
    if (leg) { drawn.push(leg.line.map((p) => toMap(...p))); const wide = clamp(goal.far / 260, 3, 16); lines("day-edge", drawn, "#ffffff", wide * 1.7, 0.5); lines("day", drawn, YOURS, wide, 0.8); const long = Math.max(1, Math.round((leg.seconds * ui.pace()) / 60)), leave = Math.floor((minutesOf(b.time) - long) / 5) * 5, free = minutesOf(b.time) - minutesOf(a.until || a.time);
      if (box) { box.textContent = free < long ? "Tight: about " + long + " min " + BY[you.mode()] + ", and you have " + Math.max(0, free) : "Leave at " + hourOf(Math.max(0, leave)) + ", about " + long + " min " + BY[you.mode()]; box.classList.toggle("care", free < long); } }
    else if (box) box.textContent = "No route found from the one before"; setTimeout(next, 10); };
  setTimeout(next, 30);
}
export function forget() { turn++; lines("day", null); lines("day-edge", null); }

// The dots of one day: yours one by one, and of the city each kind once.
function dotsOn(date, mine, all) { const own = mine.filter(on(date)).filter((one) => !one.off), more = [...new Set(all.filter(on(date)).filter((one) => !one.off && !lasts(one)).map((one) => one.colour))]; return { n: own.length + all.filter(on(date)).length, colours: [...own.map((one) => one.colour), ...more].slice(0, 4) }; }
const saysDay = (date, n) => words(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + ", " + (n ? n + (n === 1 ? " thing" : " things") : "nothing yet"), dotsRow = (colours) => ui.h("i", {}, colours.map((c) => ui.h("u", { style: "background:" + c })));
function pickDay(page, date) { page.view = "day"; page.seen = false; goDay(date); ui.render(); }
function tabs(page) { const { h } = ui, to = (id) => { page.month = null; page.view = id; page.seen = true; if (clock.yearShown() !== null) timing.toNow(); ui.render(); $page().scrollTop = 0; }; return h("div", { class: "head" }, h("div", { class: "tabs", role: "group", "aria-label": "How far you look" }, [["day", "Day"], ["month", "Month"], ["year", "Years"]].map(([id, name]) => h("button", { type: "button", "aria-pressed": String(page.view === id), onclick: () => { if (page.view !== id) to(id); } }, name))), clock.away() ? timing.nowButton(() => { page.month = null; page.start = null; page.seen = page.view !== "day"; }) : h("button", { class: "chip", onclick: () => ui.open({ kind: "agenda" }) }, "What’s coming")); }
const $page = () => document.getElementById("page");
function strip(page, date, mine, all) {
  const { h } = ui, to = (n) => { page.start = shift(page.start, n); pickDay(page, shift(date, n)); };
  return h("div", { class: "week" }, h("button", { type: "button", class: "turn", "aria-label": "A week earlier", onclick: () => to(-7) }, "‹"), Array.from({ length: 7 }, (_, k) => { const one = shift(page.start, k), { n, colours } = dotsOn(one, mine, all);
    return h("button", { type: "button", class: "one" + (one === today() ? " today" : ""), "aria-pressed": String(one === date), "aria-label": saysDay(one, n), onclick: () => pickDay(page, one) }, h("small", {}, words(one, { weekday: "short" })), h("b", {}, String(+one.slice(8))), dotsRow(colours)); }), h("button", { type: "button", class: "turn", "aria-label": "A week later", onclick: () => to(7) }, "›"));
}
// What stands on the line of the sun.
const marks = (d) => { const date = iso(d); return mineAll().filter(on(date)).filter((one) => one.time && one.date === date && !one.off).map((one) => ({ m: minutesOf(one.time), colour: one.colour })); };
function day(page) {
  page.view = clock.yearShown() !== null ? "year" : page.view ?? "day"; if (page.view === "month") return month(page); if (page.view === "year") return years(page);
  const { h } = ui, date = shownDay(), mine = mineAll(), all = city(); if (!page.start || date < page.start || date > shift(page.start, 6)) page.start = date < today() || date > shift(today(), 6) ? shift(date, -2) : today();
  const some = mine.filter(on(date)).sort((a, b) => (a.time || "00:00") < (b.time || "00:00") ? -1 : 1), more = all.filter((one) => !one.off).filter(on(date)).sort(inOrder), out = new Map(), closed = kinds.isOn("closures") ? closures().filter(closedOn(date)) : [];
  ui.pins([...pinsOf(some), ...more.filter((one) => one.here).map((one) => ({ ...one })), ...closed]); if (!page.seen) { page.seen = true; fly(some.length ? some : []); }
  const row = (one, k) => { const way = k && one.here && one.time && some.slice(0, k).some((each) => each.here && each.time && !each.off && Math.hypot(each.x - one.x, each.z - one.z) > 40) && !one.off ? h("small", { class: "leave", role: "status" }, "…") : null; if (way) out.set(one, way);
    return [way ? h("div", { class: "way1" }, h("span", {}), h("i", {}), way) : null, h("div", { class: "hour" + (one.off ? " off1" : ""), style: "--c:" + one.colour }, h("time", {}, one.time || (one.allday ? "All day" : "Any time")), h("i", {}), h("button", { class: "what", onclick: () => openThen(one) }, h("b", {}, one.name), h("small", {}, saysOf(one)), one.going ? h("em", {}, date < today() ? "You were going" : "You’re going") : null), one.here && !one.off && date >= today() ? h("button", { class: "chip", "aria-label": "Take me to " + one.name, onclick: () => take(one) }, "Take me") : one.plan && !one.where ? h("button", { class: "chip", onclick: () => ui.open({ kind: "newplan", id: one.plan }) }, "Add place") : null)]; };
  const sun = timing.dayPart(), hidden = !kinds.isOn("yours"), chosen = timing.hour();
  const result = [tabs(page), strip(page, date, mine, all), sun.sun, h("h1", { class: "which" }, dayWord(date)), sun.notes, some.length ? h("div", { class: "hours" }, some.map(row)) : h("p", { class: "soft" }, hidden ? "Your own plans are switched off." : date < today() ? "You have nothing from this day." : "Nothing planned."),
    date < today() ? null : h("button", { class: "main", onclick: () => ui.open({ kind: "newplan", date, time: chosen === null ? "" : hourOf(Math.floor(chosen / 5) * 5) }) }, "+ Add a plan"), more.length ? h("section", {}, h("h2", {}, some.length ? "Also in the city" : "In the city"), more.map((one) => card(one, date))) : null,
    things(page, "Closed that day", closed, "The closest to the middle of the map first. Only the ones that we know of today."), sun.tools, choose(page, false), keeping()];
  between(some, out); return result;
}

// ---------------------------------------------------------------- a month, and the years

function month(page) {
  const { h } = ui, date = shownDay(), mine = mineAll(), all = city(); page.month ??= date.slice(0, 7); const first = noon(page.month + "-01"), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), blank = (first.getDay() + 6) % 7, from = page.month + "-01", to = page.month + "-" + two(days);
  const turnTo = (n) => { const d = new Date(first.getFullYear(), first.getMonth() + n, 1, 12); page.month = iso(d).slice(0, 7); ui.render(); }, bars = [...mine, ...all].filter((one) => !one.off && lasts(one) && one.date <= to && one.last >= from).sort(inOrder), lanes = [];
  forget();      // the ways between the plans of one day
  // Each bar keeps its own height through the whole month.
  for (const one of bars) { const lane = lanes.findIndex((list) => list.every((other) => other.last < one.date || other.date > one.last)); if (lane < 0) lanes.push([one]); else lanes[lane].push(one); }
  ui.pins([...bars, ...mine, ...all].filter((one) => one.here && !one.off && one.date <= to && one.last >= from).filter((one, k, list) => list.findIndex((other) => other === one || (one.series && other.series === one.series)) === k));
  return [tabs(page), h("div", { class: "month" }, h("button", { type: "button", "aria-label": "The month before", onclick: () => turnTo(-1) }, "‹"), h("h1", { "aria-live": "polite" }, words(from, { month: "long", year: "numeric" })), h("button", { type: "button", "aria-label": "The next month", onclick: () => turnTo(1) }, "›")),
    h("div", { class: "days", style: "--lanes:" + Math.min(3, lanes.length) }, ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => h("small", {}, d)), Array.from({ length: blank }, () => h("span", {})), Array.from({ length: days }, (_, k) => { const one = page.month + "-" + two(k + 1), { n, colours } = dotsOn(one, mine.filter((each) => !lasts(each)), all);
      return h("button", { type: "button", class: one === today() ? "today" : null, "aria-pressed": String(one === date), "aria-label": saysDay(one, n), onclick: () => pickDay(page, one) }, h("b", {}, String(k + 1)), dotsRow(colours), lanes.slice(0, 3).map((list) => { const bar = list.find((each) => each.date <= one && each.last >= one); return h("s", bar ? { style: "background:" + bar.colour, class: (bar.date === one ? "a" : "") + (bar.last === one ? " z" : "") } : {}); })); })),
    bars.length ? h("section", {}, h("h2", {}, "Goes on for days"), bars.map((one) => card(one))) : null, h("section", {}, h("h2", {}, "Slide through the year"), timing.monthPart()), h("p", { class: "soft" }, "Events are the ones that we know of. The further ahead, the fewer."), choose(page, false)];
}
function years(page) {
  const { h } = ui, next = building(), planned = city().filter((one) => one.kind === "building"); forget(); ui.pins([]);
  return [tabs(page), ...timing.yearPart(), h("section", {}, h("h2", {}, "What is planned next"), next.length || planned.length ? [h("p", { class: "soft" }, "Building that has begun, or that has a paper for it. When it will be ready is mostly not known."), planned.map((one) => card(one)), next.map((one) => [ui.far(one), one]).sort((a, b) => a[0] - b[0]).slice(0, page.next ?? 5).map(([, one]) => thingRow(one)), next.length > (page.next ?? 5) ? h("button", { class: "chip in", onclick: () => { page.next = (page.next ?? 5) + 20; ui.render(); } }, "Show more") : null] : h("p", { class: "soft" }, "We have no list of building plans for " + index.name + " yet."))];
}

// ---------------------------------------------------------------- what is coming, without a grid

function card(one, date = "") {
  const { h } = ui; return h("div", { class: "card" + (one.off ? " off1" : ""), style: "--c:" + one.colour }, h("button", { class: "what", onclick: () => openIt(one) }, h("b", {}, one.name), h("small", {}, [one.time || (one.allday ? "All day" : one.plan ? "Any time" : null), saysOf(one)].filter(Boolean).join(", ")), one.every && !one.going ? h("small", {}, one.every) : null, h("small", { class: "sort" }, one.going ? "You’re going" : kinds.nameOf(one.kind))),
    one.event && !one.own && !one.off && !one.lost && one.city === CITY && !["closures", "building"].includes(one.kind) ? goButton(one.event) : one.plan && !one.where ? h("button", { class: "chip", onclick: () => ui.open({ kind: "newplan", id: one.plan }) }, "Add place") : null);
}
function agenda(page) {
  const { h } = ui, now = stamp(), seen = new Set();
  // Something that comes back every week is here once, at its next time. The times you go to are all here.
  const rest = city().filter((one) => !past(one, now)).sort(inOrder).filter((one) => { if (!one.series) return true; if (seen.has(one.series)) return false; seen.add(one.series); return true; });
  const some = [...yours().filter(kinds.shows), ...rest].filter((one) => !past(one, now)).sort(inOrder), groups = new Map(); for (const one of some.slice(0, page.many ?? 60)) { const date = one.date < today() ? today() : one.date; groups.set(date, [...(groups.get(date) ?? []), one]); }
  const closed = kinds.isOn("closures") ? closures() : [], built = kinds.isOn("building") ? building() : []; ui.pins([...some.filter((one) => one.here && !one.off), ...closed, ...built]); const { checked, trouble } = events.about(), nothing = !groups.size && !closed.length && !built.length;
  return [h("h1", {}, "What’s coming"), choose(page, !small),
    groups.size ? h("div", { class: "ahead1" }, [...groups].map(([date, all]) => h("section", {}, h("button", { class: "big1", "aria-label": "Go to " + words(date, { weekday: "long", day: "numeric", month: "long" }), onclick: () => ui.open({ kind: "day", date }) }, h("b", {}, String(+date.slice(8))), h("small", {}, words(date, { weekday: "short" })), date.slice(0, 7) === now.slice(0, 7) ? null : h("small", {}, words(date, { month: "short" }))), h("div", {}, all.map((one) => card(one)))))) : null, some.length > (page.many ?? 60) ? h("button", { class: "chip in", onclick: () => { page.many = (page.many ?? 60) + 60; ui.render(); } }, "Show more") : null,
    nothing ? h("p", {}, trouble ? "The list of events does not come right now." : "Nothing that we know of, of the kinds that you see. That does not mean that nothing happens.") : null,
    things(page, "Closed roads", closed, "Now or later, the closest to the middle of the map first. The list is made for cars."), things(page, "Being built, or planned", built, "The larger ones, the closest first."),
    h("button", { class: "main", onclick: () => ui.open({ kind: "newplan" }) }, "+ Add a plan"), h("p", { class: "soft" }, "The events come from city calendars and from pages that we looked at ourselves, so things are missing. " + (checked ? "Last looked at on " + words(checked, { day: "numeric", month: "long", year: "numeric" }) + ". " : "") + "Look at the page of the event before you go."), h("button", { class: "chip in", onclick: () => ui.open({ kind: "newreport", event: true }) }, "Do you know an event? Add it"), keeping()];
}

// ---------------------------------------------------------------- one plan

const planById = (id) => plans.find((one) => one.id === id);
function plan({ id }) {
  const { h } = ui, one = planById(id); if (!one) return [h("p", {}, "This plan is not here any more.")]; const about = ofPlan(one); ui.pins(pinsOf([about]));
  return [h("div", {}, h("h1", {}, one.name), h("p", { class: "soft" }, "Your plan. Only on this device.")), h("p", { class: "think" }, dayWord(one.date) + (one.time ? ", " + one.time : "") + (one.until ? " until " + one.until : "")), one.place ? h("p", {}, [one.place.name, cityWord(about)].filter(Boolean).join(", ")) : null, one.note ? h("p", {}, one.note) : null,
    about.here ? h("button", { class: "main", onclick: () => take(about) }, "Take me here") : null, h("div", { class: "row wrap" }, h("button", { class: "chip", onclick: () => ui.open({ kind: "newplan", id }) }, "Change it"), h("button", { class: "chip", onclick: () => ui.open({ kind: "day", date: one.date }) }, "See that day"), h("button", { class: "chip", onclick: () => { const was = plans; plans = plans.filter((each) => each !== one); save(); ui.goBack(); ui.say("Your plan is gone.", ["Undo", () => { plans = was; save(); ui.render(); }]); } }, "Remove")), one.place && one.place.city !== CITY ? null : reminder(one)];
}
function newplan(page) {
  const { h } = ui, old = page.id ? planById(page.id) : null, draft = (page.draft ??= old ? structuredClone(old) : { name: "", date: page.date ?? today(), time: page.time ?? "", until: "", note: "", place: page.place ?? null });
  const why = h("p", { class: "soft", role: "status" }), keep = h("button", { class: "main" }, "Save"), look = () => { const bad = !draft.name.trim() ? "Give it a name." : !DATE.test(draft.date) ? "Pick a day." : draft.until && !draft.time ? "When does it begin?" : draft.until && draft.until <= draft.time ? "It ends before it begins." : ""; why.textContent = bad; keep.disabled = !!bad; };
  const field = (label, key, about) => h("label", { class: "field" }, h("span", {}, label), h("input", { class: "text", ...about, value: draft[key], oninput: (e) => { draft[key] = e.target.value; look(); } })), note = h("textarea", { maxlength: 600, placeholder: "Anything to remember?", "aria-label": "Anything to remember", oninput: () => { draft.note = note.value; } }); note.value = draft.note;
  keep.onclick = () => { const one = tidy({ ...draft, id: old?.id ?? crypto.randomUUID(), changed: Date.now() }); if (!one) return look(); plans = old ? plans.map((each) => (each === old ? one : each)) : [...plans, one]; save(); ui.toDay(one.date); ui.say(old ? "Changed." : "It is in your day."); }; look();
  if (draft.place) ui.pins(pinsOf([{ ...ofPlan({ id: "", until: "", ...draft, name: draft.name || draft.place.name }) }]));
  return [h("h1", {}, old ? "Change your plan" : "A new plan"), field("What?", "name", { maxlength: 80, placeholder: "Lunch with a friend" }), field("Which day?", "date", { type: "date" }), h("div", { class: "pair1" }, field("From", "time", { type: "time" }), field("Until", "until", { type: "time" })),
    h("section", {}, h("h2", {}, "Where?"), draft.place ? h("div", { class: "head" }, h("b", {}, draft.place.name + (draft.place.city === CITY ? "" : ", in " + CITIES[draft.place.city])), h("div", { class: "chips" }, h("button", { class: "chip", onclick: () => ui.open({ kind: "choose", role: "plan" }) }, "Change"), h("button", { class: "chip", "aria-label": "Take the place away", onclick: () => { draft.place = null; ui.pins([]); ui.render(); } }, "×"))) : h("button", { class: "quiet", onclick: () => ui.open({ kind: "choose", role: "plan" }) }, "Add a place")), note, why, h("div", { class: "row" }, keep, h("button", { class: "quiet", onclick: () => ui.goBack() }, "Cancel"))];
}
// A place that you searched for or tapped, for the plan that you are writing.
export const asPlace = (one) => ({ name: text(one.name, 120) || "A place", at: toEarth(one.x, one.z).map((v) => Math.round(v * 1e6) / 1e6), city: CITY });

// ---------------------------------------------------------------- a reminder, and a copy

function download(name, type, content) { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([content], { type })); link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 20000); }
// One plan as a calendar file (RFC 5545): lines end with a return, and none is longer than 75 bytes.
export function icsOf(one) {
  const clean = (s) => String(s).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n"), utc = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ""), [y, m, d] = one.date.split("-").map(Number), at = (hour) => utc(clock.momentOf(y, m - 1, d, minutesOf(hour)));
  const fold = (line) => { const out = []; let part = "", size = 0; for (const c of line) { const n = new Blob([c]).size; if (size + n > 74) { out.push(part); part = " "; size = 1; } part += c; size += n; } return [...out, part].join("\r\n"); };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//opensourceoutside//city atlas//EN", "BEGIN:VEVENT", "UID:" + one.id + "@opensourceoutside.org", "DTSTAMP:" + utc(Date.now()), ...(one.time ? ["DTSTART:" + at(one.time), "DTEND:" + at(one.until || hourOf(Math.min(1439, minutesOf(one.time) + 60)))] : ["DTSTART;VALUE=DATE:" + one.date.replaceAll("-", ""), "DTEND;VALUE=DATE:" + shift(one.date, 1).replaceAll("-", "")]), "SUMMARY:" + clean(one.name),
    ...(one.place ? ["LOCATION:" + clean(one.place.name + ", " + CITIES[one.place.city]), "GEO:" + one.place.at[1] + ";" + one.place.at[0]] : []), ...(one.note ? ["DESCRIPTION:" + clean(one.note)] : []), ...(one.time ? ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + clean(one.name), "TRIGGER:-PT1H", "END:VALARM"] : []), "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
const reminder = (one) => (one.date < today() ? null : ui.h("section", {}, ui.h("h2", {}, "Want a reminder?"), ui.h("p", { class: "soft" }, "The map cannot ring when it is closed. Your phone’s own calendar can" + (one.time ? ", an hour before." : ".") + " It gets a copy: when you change your plan here, that one stays as it was."), ui.h("button", { class: "chip in", onclick: () => download("plan-" + one.date + ".ics", "text/calendar", icsOf(one)) }, "Put it in my phone’s calendar")));

export const copyOf = () => JSON.stringify({ format: "skatemap-plans", version: 1, plans, going });
// Puts a copy back beside what is here. Of the same plan the one that was changed last stays.
export function putBack(content) {
  let got = null; try { got = JSON.parse(content); } catch { /* said below */ } if (got?.format !== "skatemap-plans" || !Array.isArray(got.plans) || !Array.isArray(got.going)) throw new Error("this is not a copy of your plans");
  const all = new Map(plans.map((one) => [one.id, one])); let n = 0; for (const one of got.plans.map(tidy).filter(Boolean)) if (!all.has(one.id) || all.get(one.id).changed < one.changed) { all.set(one.id, one); n++; } plans = [...all.values()];
  for (const one of got.going.map(tidyGoing).filter(Boolean)) if (!goes(one.id)) { going.push(one); n++; } save(); return n;
}
function keeping() {
  const { h } = ui, file = h("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async () => { const one = file.files[0]; if (!one) return; try { const n = putBack(await one.text()); ui.render(); ui.say(n ? n + (n === 1 ? " thing" : " things") + " put back." : "Everything in it was here already."); } catch (error) { ui.say("Nothing changed: " + error.message + "."); } } });
  return h("details", {}, h("summary", {}, "Keep your plans safe"), h("div", {}, h("p", {}, "Your plans are only in this browser. Nobody else can see them, and we cannot get them back for you. If you clear your browser, they are gone, so save a copy now and then. You can also take that copy to another device."), h("div", { class: "chips" }, h("button", { class: "chip", disabled: !plans.length && !going.length, onclick: () => download("my-plans-" + today() + ".json", "application/json", copyOf()) }, "Save a copy"), h("button", { class: "chip", onclick: () => file.click() }, "Put a copy back"), file)));
}

// ---------------------------------------------------------------- begin

const ICON = "M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4";
// In the menu: what comes next today, in one line.
export function button() { const { h } = ui, now = stamp(), some = yours().filter(on(today())).filter((one) => !one.off && !past(one, now)).sort(inOrder), next = some.find((one) => one.time && today() + "T" + one.time >= now) ?? some[0]; return h("button", { class: "yourday", onclick: () => ui.open({ kind: "day" }) }, ui.S(ICON), h("span", {}, h("b", {}, "Your day"), h("small", {}, next ? (next.time ? next.time + " " : "") + next.name + (some.length > 1 ? ", and " + (some.length - 1) + " more" : "") : "Nothing planned today"))); }
export function setup(given) { ui = given; Object.assign(ui.PAGES, { day, agenda, plan, newplan }); }
export { marks };

// Events. Your own is on your own map at once, and only you see it. To show it to everybody you send it by email (sharing.js), a person looks at it,
// and only then it goes into the list that comes with the website: events/<city>.json. Nothing gets on that list by itself.
//   { "checked": "2026-12-26" or null, "events": [{ id, name, at: [lng, lat], place, from, until, by, link, note, source, checked, off }] }
//   from and until are in the clock of the city, "2026-12-26T19:30". source: where we know it from. off: true when it is called off.
//   kind: what it is, one of the names in kinds.js ("volunteering", "market", "culture", "sport", "library", "meetings", "building", "closures"). Without it, it is "other".
//   allday: true when only the days are known, from "...T00:00" until "...T23:59".
//   Something that comes back every week has, instead of from and until: every: [2, 5] (0 is Sunday), starts, ends ("" when not known), first, last, and
//   skip: [days without it]. Keep last at most a few months away: then it goes away by itself when nobody looks at it any more.
// What is over goes away by itself.
import * as store from "./app/js/store.js";
import * as fixing from "./fixing.js";
import * as shots from "./shots.js";
import * as photoshare from "./photoshare.js";
import * as kinds from "./kinds.js";
import { CITY, index, toMap, toEarth, inside, lines, circle } from "./world.js";

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/, KEY = "atlas-events", words = (s, n) => String(s ?? "").trim().slice(0, n), COLOUR = "#a02bd6"; let ui = null, listed = [], checked = null, trouble = false;
const link = (s) => { const one = words(s, 300); if (!one) return ""; try { const url = new URL(/^[a-z]+:/i.test(one) ? one : "https://" + one); return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : ""; } catch { return ""; } };
// Whatever comes in, from the list or from storage: only what we know how to show.
function tidy(one, own) {
  if (!Array.isArray(one?.at) || !one.at.every(Number.isFinite) || !TIME.test(one.from) || !words(one.name, 80)) return null; const [x, z] = toMap(...one.at);
  return { id: words(one.id, 60), city: own ? one.city : CITY, event: true, own, name: words(one.name, 80), at: one.at, x, z, place: words(one.place, 120), from: one.from, until: TIME.test(one.until) && one.until >= one.from ? one.until : "", by: words(one.by, 80), link: link(one.link), note: words(one.note, 600), source: words(one.source, 160), checked: words(one.checked, 10), off: !!one.off, kind: own ? "yours" : Object.hasOwn(kinds.KINDS, one.kind) && one.kind !== "yours" ? one.kind : "other", mine: own, allday: !!one.allday, series: own ? "" : words(one.series, 60), every: own ? "" : words(one.everyWords, 90) };
}
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// What comes back every week becomes one event for each time.
function times(one) {
  if (!Array.isArray(one?.every)) return [one]; const out = [], days = one.every.filter((d) => WEEK[d]).map((d) => WEEK[d]), everyWords = "Every " + (days.length > 1 ? days.slice(0, -1).join(", ") + " and " + days.at(-1) : days[0]);
  for (const d = new Date(one.first + "T12:00"), end = new Date(one.last + "T12:00"); d <= end && out.length < 200; d.setDate(d.getDate() + 1)) { const date = d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); if (one.every.includes(d.getDay()) && !one.skip?.includes(date)) out.push({ ...one, id: one.id + "@" + date, series: one.id, everyWords, from: date + "T" + one.starts, until: one.ends ? date + "T" + one.ends : "" }); }
  return out;
}
// What comes back, but not every week: its page says when the next times are.
function again() { const sets = new Map(); for (const one of listed) if (one.series && !one.every) sets.set(one.series, [...(sets.get(one.series) ?? []), one]);
  for (const set of sets.values()) for (const one of set) { const later = set.filter((other) => other.from.slice(0, 10) > one.from.slice(0, 10)).map((other) => other.from).sort(), short = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); if (later.length) one.every = "Also on " + later.slice(0, 3).map(short).join(", ") + (later.length > 3 ? " and later" : ""); } }
await store.ready(); let mine = store.read(KEY, []).map((one) => tidy(one, true)).filter(Boolean);
const save = () => store.keep(KEY, mine.map(({ x, z, event, own, source, checked: on, kind, mine: yours, ...one }) => one));
// The clock of the city, written like the times above, so that they can be compared as they are.
const two = (n) => String(n).padStart(2, "0"), clock = () => { const d = ui.now(); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes()); };
export const isOver = (one, now = clock()) => (one.until || one.from.slice(0, 10) + "T23:59") < now;
const all = () => [...listed, ...mine.filter((one) => one.city === CITY && inside(one.x, one.z) && !listed.some((other) => other.id === one.id))];
export const every = () => all(), about = () => ({ checked, trouble });
// Of something that comes back every week only the next time.
export const now = () => { const t = clock(), seen = new Set(); return all().filter((one) => !isOver(one, t)).sort((a, b) => (a.from < b.from ? -1 : 1)).filter((one) => { if (!one.series) return true; if (seen.has(one.series)) return false; seen.add(one.series); return true; }); };
let extra = () => null; export const extraIs = (make) => { extra = make; };      // what your day (day.js) puts on the page of an event
export const byId = (id) => all().find((one) => one.id === id), own = () => mine.filter((one) => one.city === CITY);
const day = (t) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(String(t).slice(0, 4) === clock().slice(0, 4) ? {} : { year: "numeric" }) }), dayWord = (t) => { const today = clock().slice(0, 10), next = new Date(today + "T12:00"); next.setDate(next.getDate() + 1); return t.slice(0, 10) === today ? "Today" : t.slice(0, 10) === next.getFullYear() + "-" + two(next.getMonth() + 1) + "-" + two(next.getDate()) ? "Tomorrow" : day(t); };
export const when = (one) => one.allday ? (one.until.slice(0, 10) > one.from.slice(0, 10) ? day(one.from) + " until " + day(one.until) : dayWord(one.from) + ", all day") : dayWord(one.from) + ", " + one.from.slice(11) + (one.until ? " until " + (one.until.slice(0, 10) === one.from.slice(0, 10) ? "" : day(one.until) + ", ") + one.until.slice(11) : "");
export const says = (one) => (one.off ? "Called off. " : "") + when(one) + (one.own ? ". Only you see it" : one.every ? ". " + one.every : "");
export const today = () => now().filter((one) => !one.off && one.from.slice(0, 10) <= clock().slice(0, 10));
export const toShare = ({ id, city, name, at, place, from, until, by, link: url, note, off }) => ({ id, city, name, at, place, from, until, by, link: url, note, off });
export const inWords = (one) => ["An event: " + one.name + (one.off ? " (called off)" : ""), one.from.replace("T", " ") + (one.until ? " until " + one.until.replace("T", " ") : ""), one.place, one.by ? "By: " + one.by : null, one.link || null, one.note || null].filter(Boolean).join("\n");
photoshare.eventsAre((ref) => { const one = mine.find((each) => "event/" + each.id === ref); return one && one.city === CITY ? { name: one.name, at: one.at, key: ref } : null; });

export async function setup(given) {
  ui = given; const { h, PAGES } = ui;
  const row = (one) => h("button", { class: "item" + (one.off ? " off1" : ""), onclick: () => ui.show(one) }, h("b", {}, one.name), h("em", {}, ui.distance(ui.far(one))), h("small", {}, says(one) + (one.place ? ". " + one.place : "")));
  const goes = (one) => h("section", {}, h("h2", {}, "Show it to everybody?"), h("p", { class: "soft" }, "Send it to us by email. A person looks at it first, and then it goes on the map for everybody." + (tooSoon(one) ? "" : " That takes some days.")), tooSoon(one) ? h("p", { class: "care" }, "It begins within a few days. That is probably too soon to get it online.") : null, h("button", { class: "quiet", onclick: () => { ui.only("events", one.id); ui.open({ kind: "share" }); } }, "Share this event"));
  const tooSoon = (one) => (new Date(one.from) - new Date(clock())) / 86400000 < 4;
  PAGES.events = (page) => { const some = now(), many = page?.many ?? 40, over = own().filter((one) => isOver(one)); ui.pins(some.filter((one) => !one.off).map((one) => ({ ...one, colour: COLOUR })));
    return [h("h1", {}, "Events"), some.length ? h("div", {}, some.slice(0, many).map(row), some.length > many ? h("button", { class: "chip in", onclick: () => { page.many = many + 40; ui.render(); } }, "Show more") : null) : h("p", {}, trouble ? "The list of events does not come right now." : "Nothing we know of in " + index.name + "."), h("p", { class: "soft" }, "It comes from city calendars and from pages that we looked at ourselves, so things are missing. " + (checked ? "Last looked at on " + day(checked + "T12:00") + "." : "Nobody filled it yet.")), h("button", { class: "main", onclick: () => ui.open({ kind: "newreport", event: true }) }, "Add an event"),
      over.length ? h("section", {}, h("h2", {}, "Yours, and over"), over.map(row)) : null]; };
  // One place can have many events, and the map shows one star there. So the page of one names the others, and the stories of that spot.
  const alsoHere = (one, page) => { const close = (other) => Math.hypot(other.x - one.x, other.z - one.z) < 40, tales = ui.tales().filter(close), some = now().filter((other) => other.id !== one.id && (!one.series || other.series !== one.series) && close(other)), many = page.also ?? 5; if (!some.length && !tales.length) return null;
    return h("section", {}, h("h2", {}, "Also here"), tales.map((tale) => h("button", { class: "item", onclick: () => ui.show(tale) }, h("b", {}, tale.n), h("em", {}, "Story"), h("small", {}, tale.what))), some.slice(0, many).map((other) => h("button", { class: "item", onclick: () => ui.show(other) }, h("b", {}, other.name), h("small", {}, says(other)))), some.length > many ? h("button", { class: "chip in", onclick: () => { page.also = many + 15; ui.render(); } }, "Show more") : null); };
  PAGES.event = (page) => { const { id } = page;
    const one = byId(id) ?? own().find((each) => each.id === id); if (!one) return [h("p", {}, "This event is not here any more.")]; lines("ring", circle(one.x, one.z, 7), COLOUR, 2.5); const theirs = mine.find((each) => each.id === id), set = (about, text) => { const was = { ...theirs }; Object.assign(theirs, about); save(); ui.changed(); ui.render(); ui.say(text, ["Undo", () => { Object.assign(theirs, was); save(); ui.changed(); ui.render(); }]); };
    return [h("div", {}, h("h1", {}, one.name), h("p", { class: "soft" }, one.own ? "Only you see it." : theirs ? "Your event. Everybody sees it." : "Everybody sees it.")), one.off ? h("p", { class: "care" }, "It is called off.") : isOver(one) ? h("p", { class: "care" }, "This is over.") : null, h("p", { class: "think" }, when(one), one.every ? h("small", { style: "display:block" }, one.every) : null), extra(one), one.place ? h("p", {}, one.place) : null, one.note ? h("p", {}, one.note) : null, one.kind === "meetings" && index.country === "us" ? h("p", {}, "A meeting of the city is open to everybody. You can come and listen, and there is a moment when you can speak. ", h("a", { href: "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=54954.3.", target: "_blank", rel: "noreferrer noopener" }, "The law of California")) : null,
      h("dl", {}, one.by ? [h("dt", {}, "By"), h("dd", {}, one.by)] : null, one.link ? [h("dt", {}, "More"), h("dd", {}, h("a", { href: one.link, target: "_blank", rel: "noreferrer noopener" }, new URL(one.link).hostname.replace(/^www\./, "")))] : null, h("dt", {}, "We know it from"), h("dd", {}, one.own ? "You" : (one.source || "Not written down") + (one.checked ? ", checked on " + day(one.checked + "T12:00") : ""))),
      ui.go(one), alsoHere(one, page), theirs ? shots.row({ ref: "event/" + id }) : null,
      theirs ? h("div", { class: "row wrap" }, h("button", { class: "chip", onclick: () => ui.open({ kind: "newevent", id }) }, "Change it"), h("button", { class: "chip", onclick: () => set({ off: !theirs.off }, theirs.off ? "It goes on after all." : "Called off.") }, theirs.off ? "It goes on after all" : "It is called off"), h("button", { class: "chip", onclick: () => { const at = mine.indexOf(theirs); mine.splice(at, 1); save(); ui.changed(); ui.goBack(); ui.say("Taken off your map.", ["Undo", () => { mine.splice(at, 0, theirs); save(); ui.changed(); ui.render(); }]); } }, "Remove")) : null,
      theirs && !one.own ? h("p", { class: "soft" }, "Did you change something, or is it called off? Share it again, because everybody still sees the old one.") : null, theirs && !isOver(one) ? goes(theirs) : null];
  };
  PAGES.newevent = (page) => {
    const old = page.id ? mine.find((one) => one.id === page.id) : null, draft = (page.draft ??= old ? { ...old } : { name: "", at: toEarth(page.x, page.z).map((v) => Math.round(v * 1e6) / 1e6), place: fixing.whereIs(page.x, page.z), from: "", until: "", by: "", link: "", note: "" }); const [x, z] = toMap(...draft.at); lines("ring", circle(x, z, 7), COLOUR, 2.5);
    const why = h("p", { class: "soft", role: "status" }), keep = h("button", { class: "main" }, "Save"), look = () => { const bad = !draft.name.trim() ? "It needs a name." : !TIME.test(draft.from) ? "It needs a day and a time." : draft.until && draft.until < draft.from ? "It ends before it begins." : draft.link.trim() && !link(draft.link) ? "The link is not an address of a page." : isOver({ ...draft, until: draft.until }) ? "That time has passed." : ""; why.textContent = bad; keep.disabled = !!bad; };
    const field = (label, key, about = {}) => h("label", { class: "field" }, h("span", {}, label), h("input", { class: "text", maxlength: 120, ...about, value: draft[key], oninput: (e) => { draft[key] = e.target.value; look(); } }));
    const note = h("textarea", { maxlength: 600, placeholder: "Anything to add? For instance if it is free, or what to bring.", "aria-label": "Your own words", oninput: () => { draft.note = note.value; } }); note.value = draft.note;
    keep.onclick = () => { const one = tidy({ ...draft, id: old?.id ?? crypto.randomUUID(), city: CITY, link: link(draft.link), off: old?.off }, true); if (!one) return look(); if (old) mine[mine.indexOf(old)] = one; else mine.push(one); save(); (old ? Promise.resolve() : shots.give("event/" + one.id)).then(() => { ui.changed(); ui.open({ kind: "event", id: one.id }, true); ui.say(old ? "Changed." : "It is on your map now. Only you see it."); }).catch(store.trouble.tell); }; look();
    return [h("div", {}, h("h1", {}, old ? "Change your event" : "A new event"), h("p", { class: "soft" }, "Not at somebody’s home, and only names of people who want that.")), field("What is it?", "name", { maxlength: 80 }), field("From", "from", { type: "datetime-local" }), field("Until, if you know", "until", { type: "datetime-local" }), field("Where, in words", "place"), field("Who organizes it?", "by", { maxlength: 80 }), field("A link with more", "link", { maxlength: 300, inputmode: "url", placeholder: "https://" }), note, old ? null : shots.row({ label: "Add a photo" }), why, h("div", { class: "row" }, keep, h("button", { class: "quiet", onclick: () => ui.goBack() }, "Cancel"))];
  };
  try { const answer = await fetch("events/" + CITY + ".json"); if (!answer.ok) throw new Error("no list of events"); const got = await answer.json(); checked = /^\d{4}-\d\d-\d\d$/.test(got.checked) ? got.checked : null; listed = got.events.flatMap(times).map((one) => tidy(one, false)).filter((one) => one && inside(one.x, one.z)); again(); } catch (error) { trouble = true; console.warn(error.message); } ui.changed();
}

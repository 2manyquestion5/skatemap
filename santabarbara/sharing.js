// Sharing what you fixed, what you reported and, only if you want, your rides. Nothing is ticked beforehand, and you see exactly what is in it.
// It becomes one text file that you send yourself. The last line is for Groundwork.
import * as phone from "./app/js/guide/city.js";
import * as known from "./app/js/guide/spots.js";
import * as reports from "./app/js/guide/reports.js";
import { NO_WHEELS } from "./app/js/gear.js";
import { rideMetres, pieces } from "./app/js/ride.js";
import { distance } from "./app/js/routes.js";
import * as fixing from "./fixing.js";
import * as data from "./ridedata.js";
import * as shots from "./shots.js";
import * as photoshare from "./photoshare.js";
import * as events from "./events.js";
import * as address from "./address.js";
import { CITY } from "./world.js";

const { metresBetween } = phone, at = (p) => [p.lng, p.lat]; let ui = null; export const HIDDEN = 200;
// Every place where a ride of yours began or ended, as it was recorded and as you corrected it. Holes in a ride count too: there you were for a while.
export const ends = () => phone.rides.flatMap((ride) => [ride, data.asFixed(ride)].flatMap(({ points }) => [at(points[0]), at(points.at(-1))]));
const close = (spot, all) => all.some((end) => metresBetween(end, spot) <= HIDDEN);
// One ride without its ends, without a date or time of day, without names and your own words. Its corrections get the numbers of the points that are left.
export function rideToShare(ride, all = ends()) {
  const edit = data.editOf(ride), fixed = data.asFixed(ride), keep = ride.points.map((p, n) => n).filter((n) => !close(at(ride.points[n]), all) && !close(at(fixed.points[n]), all)); if (keep.length < 2) return null; const to = new Map(keep.map((n, k) => [n, k])), start = ride.points[keep[0]].time;
  const span = ({ from, to: last, ...rest }) => { const inside = keep.filter((n) => n >= from && n <= last); return inside.length ? [{ from: to.get(inside[0]), to: to.get(inside.at(-1)), ...rest }] : []; };
  const { note, ...about } = edit.about, setup = fixed.setup ? { ...fixed.setup, name: undefined, known: { ...fixed.setup.known, bearings: undefined } } : null;
  return JSON.parse(JSON.stringify({ id: ride.id, mode: fixed.mode, carried: ride.carried ?? null, stance: ride.stance ?? null, riding: ride.riding ?? null, setup, points: keep.map((n) => { const { lng, lat, time, accuracy = null, speed = null, altitude = null, altitudeAccuracy = null, shake = null } = ride.points[n]; return { lng, lat, time: time - start, accuracy, speed, altitude, altitudeAccuracy, shake }; }),
    edit: { about, parts: edit.parts.flatMap(span), moved: Object.fromEntries(Object.entries(edit.moved).filter(([n]) => to.has(+n)).map(([n, v]) => [to.get(+n), v])), ...(edit.places?.length ? { places: edit.places.flatMap(span) } : {}) } }));
}
const fixToShare = ({ kind, sort, city, name, what, at: spot, guess, said, date, pieces: parts }) => JSON.parse(JSON.stringify({ kind, sort, city, name, what, at: spot, guess, said, date, pieces: parts }));
// The list of reports is of all cities together, so the place itself says which city it is. Null when it is in none of them.
const MIDDLES = { groningen: [6.57, 53.22], "santa-barbara": [-119.70, 34.42], "long-beach": [-118.19, 33.77], pasadena: [-118.13, 34.16], "downtown-la": [-118.25, 34.04] },
  cityOf = (spot) => { const [id, far] = Object.keys(MIDDLES).map((one) => [one, metresBetween(MIDDLES[one], spot)]).sort((a, b) => a[1] - b[1])[0]; return far < 30000 ? id : null; };       // the closest one: downtown LA and Pasadena are only 16 km apart
const reportToShare = (one) => ({ id: one.id, city: cityOf(one.at), date: new Date(one.made).toISOString().slice(0, 10), at: one.at, place: one.place, street: one.street, accuracy: one.accuracy, late: one.late, sort: one.sort ?? undefined, missing: one.missing ?? undefined, thing: one.thing?.name, what: one.what, bad: one.bad, grounds: (one.grounds ?? []).map(({ ground, colour, laid }) => ({ ground, colour, laid })), note: one.note, photos: [] }), spotToShare = ({ id, what, at: spot, name, note }) => ({ id, city: CITY, what, at: spot, name, note });
const secret = (fix) => fix.secret || !!known.all().find((s) => s.id === fix.key)?.secret, spotsOf = (fix) => [fix.at, fix.said?.at, ...(fix.pieces ?? []).map((p) => p.slice(0, 2))].filter(Boolean);
const place = ([lng, lat]) => lat.toFixed(5) + ", " + lng.toFixed(5);

// Within some metres of something secret: then it would still show where that is.
const hidden = (at) => !!at && [...known.own.filter((one) => one.secret).map((one) => one.at), ...[...fixing.fixes.values()].filter((one) => one.secret).flatMap(spotsOf)].some((spot) => metresBetween(spot, at) < 15);
// Your own spots. A secret one is never here, and one that you got from somebody else is theirs to share.
const spotsMine = () => known.own.filter((one) => !one.secret && !one.from);
// Photos of this city, of things that are not secret.
const photosMine = () => shots.every().map((one) => [one, photoshare.aboutOf(one.ref)]).filter(([, about]) => about && !about.secret && !hidden(about.at));
const ticked = { fixes: new Set(), reports: new Set(), rides: new Set(), spots: new Set(), photos: new Set(), events: new Set() }; export const take = (id) => ticked.photos.add(id);
// Ticked just now: only this, for instance one thing that you want to share from its own page.
export const only = (kind, id) => { for (const set of Object.values(ticked)) set.clear(); ticked[kind].add(id); };
export function parcel() {
  const all = ends(), fixes = [...fixing.fixes.values()].filter((one) => ticked.fixes.has(one.key) && !secret(one)), told = reports.list.filter((one) => ticked.reports.has(one.id) && !hidden(one.at)), rides = phone.rides.filter((one) => ticked.rides.has(one.id)).map((one) => rideToShare(one, all)).filter(Boolean), spots = spotsMine().filter((one) => ticked.spots.has(one.id)), chosen = photosMine().filter(([one]) => ticked.photos.has(one.id) && (one.looked || one.blurred)).map(([one]) => one), photos = chosen.map((one, n) => photoshare.toShare(one, n + 1));
  const happens = events.own().filter((one) => ticked.events.has(one.id)), words = [...happens.map((one) => events.inWords(one) + "\nPlace: " + place(one.at)), ...spots.map((one) => ["A spot: " + one.name, one.what, one.note, "Place: " + place(one.at)].filter(Boolean).join("\n")), ...fixes.map((one) => [one.name + ", " + one.what, "I say: " + fixing.inWords(one.said, one), "The map guessed: " + fixing.inWords(one.guess, one), one.date + ". Place: " + place(one.said.at ?? one.at)].join("\n")), ...told.map((one) => ["I saw: " + reports.name(one), one.thing ? "About: " + one.thing.name : null, one.place, one.note, reportToShare(one).date + ". Place: " + place(one.at)].filter(Boolean).join("\n")), ...rides.map((one, n) => "Journey " + (n + 1) + ": " + distance(long(one)) + ", " + one.points.length + " points, without its beginning and end"), ...photos.map((one, n) => one.file + ": " + photoshare.inWords(chosen[n]) + ". " + photoshare.usesOf(chosen[n]) + ".")];
  return { words, chosen, content: { format: "skatemap-shared", version: 3, reports: told.map(reportToShare), fixes: fixes.map(fixToShare), spots: spots.map(spotToShare), events: happens.map(events.toShare), photos, rides } };
}
const long = (one) => pieces(one).ridden.reduce((s, line) => s + line.slice(1).reduce((t, q, k) => t + metresBetween(line[k], q), 0), 0);
const textOf = ({ words, content }) => words.join("\n\n") + "\n\nFor Groundwork: " + JSON.stringify(content) + "\n";

export function setup(given) {
  ui = given; const { h, PAGES } = ui;
  const tick = (set, id, name, small, more) => h("label", { class: "tick onway" }, h("input", { type: "checkbox", checked: set.has(id), onchange: (e) => { if (e.target.checked) set.add(id); else set.delete(id); ui.render(); } }), h("span", {}, h("b", {}, name), h("small", {}, small)), h("em", {}, more ?? ""));
  PAGES.share = () => {
    const all = ends(), fixes = [...fixing.fixes.values()], open = fixes.filter((one) => !secret(one)), told = reports.list.filter((one) => !hidden(one.at)), spots = spotsMine(), photos = photosMine(), near = (spots) => (spots.some((s) => close(s, all)) ? ". Close to where a journey of yours starts or ends" : ""), rides = [...phone.rides].reverse(), able = new Map(rides.map((one) => [one.id, rideToShare(one, all)]));
    for (const one of rides) if (!able.get(one.id)) ticked.rides.delete(one.id); const got = parcel(), n = got.words.length, text = textOf(got), warn = [...got.content.fixes.map(spotsOf), ...got.content.reports.map((one) => [one.at]), ...got.content.spots.map((one) => [one.at]), ...got.content.photos.filter((one) => one.about).map((one) => [one.about.at])].some((spots) => near(spots));
    return [h("div", {}, h("h1", {}, "Share"), h("p", { class: "soft" }, "Tick what may go along. You see all of it first, and you send it yourself.")),
      h("section", {}, h("h2", {}, "What I fixed, added and told"), open.length || told.length || spots.length || events.own().length ? h("div", {}, open.map((one) => tick(ticked.fixes, one.key, one.name, (fixing.inWords(one.said, one) || one.what) + near(spotsOf(one)))), events.own().filter((one) => !events.isOver(one)).map((one) => tick(ticked.events, one.id, one.name, "Event. " + events.when(one))), spots.map((one) => tick(ticked.spots, one.id, one.name, one.what + near([one.at]))), told.map((one) => tick(ticked.reports, one.id, reports.name(one), one.place + near([one.at])))) : h("p", {}, "Nothing yet."), fixes.length > open.length || known.own.some((one) => one.secret) ? h("p", { class: "soft" }, "What you made secret is not here.") : null),
      photos.length ? h("section", {}, h("h2", {}, "My photos"), h("p", { class: "soft" }, "How much goes along with a photo?"), h("div", { class: "chips" }, Object.entries(photoshare.LEVELS).map(([id, [name]]) => h("button", { class: "chip", "aria-pressed": String(photoshare.standard() === id), onclick: () => { photoshare.setStandard(id); ui.render(); } }, name))), h("p", { class: "soft" }, "Now " + photoshare.LEVELS[photoshare.standard()][1] + ". On the photo itself you can choose something else."),
        h("div", {}, photos.map(([one, about]) => { const seen = one.looked || one.blurred; return h("div", { class: "along" }, h("input", { type: "checkbox", "aria-label": "Share the photo of " + about.name, checked: ticked.photos.has(one.id) && seen, onchange: (e) => { if (!e.target.checked) ticked.photos.delete(one.id); else if (seen) ticked.photos.add(one.id); else return ui.open({ kind: "photo", id: one.id, take: true }); ui.render(); } }), h("img", { src: one.url, alt: "" }), h("span", {}, h("b", {}, about.name), h("small", {}, photoshare.inWords(one) + (about.at ? near([about.at]) : "") + ". " + photoshare.usesOf(one) + "."), h("button", { class: "link", onclick: () => ui.open({ kind: "photo", id: one.id, take: !ticked.photos.has(one.id) }) }, seen ? "Change" : "Look for faces and number plates first"))); }))) : null,
      warn ? h("p", { class: "care" }, "Something you ticked is within " + HIDDEN + " m of where a journey of yours starts or ends. A fix at your own door says something about where you live.") : null,
      rides.length ? h("section", {}, h("h2", {}, "My journeys too"), h("p", { class: "soft" }, "Everything within " + HIDDEN + " m of where any journey of yours starts or ends is left out, and so are the date and the time. It still shows the streets you use."), h("div", {}, rides.map((one) => { const left = able.get(one.id); return left ? tick(ticked.rides, one.id, new Date(one.started).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long" }), ui.rideOn(data.asFixed(one)) || "Journey", distance(long(left)) + " of " + distance(rideMetres(one))) : h("p", { class: "soft" }, new Date(one.started).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long" }) + ": too short to share. Nothing is left without its ends."); }))) : null,
      n ? h("details", {}, h("summary", {}, "See exactly what is in it"), h("pre", { class: "exact" }, text)) : null,
      n ? address.part(navigator.canShare ? undefined : "Your browser saves the files in your downloads. Put them in an email to this address:") : null,
      h("button", { class: "main", disabled: !n, onclick: () => give([new File([text], "skatemap-fixes.txt", { type: "text/plain" }), ...got.chosen.map((one, k) => new File([one.blob], got.content.photos[k].file, { type: "image/jpeg" }))]).catch((error) => ui.say("Sharing did not work: " + error.message)) }, n ? "Share " + n + (n === 1 ? " thing" : " things") : "Tick something first"), h("p", { class: "soft" }, "What you think of a place (good, not for me) is never in it. Secret spots are never in it either.")];
  };
}
// Files go to the share menu of the phone, or to your downloads. Nothing is sent by itself.
export async function give(files) {
  if (navigator.canShare?.({ files })) { try { return await navigator.share({ files, title: "skatemap" }); } catch (error) { if (error.name === "AbortError") return; } }
  for (const file of files) { const link = document.createElement("a"); link.href = URL.createObjectURL(file); link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 20000); await new Promise((done) => setTimeout(done, 250)); }
  ui.say("Saved in your downloads: " + files.map((one) => one.name).slice(0, 3).join(", ") + (files.length > 3 ? " and more" : "") + ". You send it yourself.");
}

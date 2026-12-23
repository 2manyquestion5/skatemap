// The skate guide. Four things never move: search, the panel, the tools and the bar.
// Every section works the same: a list, one thing from it, and the choice between the map and a page.

import { network, planner, map, streets, slopes, town, parks, after, before, felt, rides, beats, whole, calm, esc, marker, drawn, point, lineOf, bearing, riseOf, show, shows, photoAt, metresBetween, fromAbove, SIGNS, centre, info as city, cityCredit, creditOf, choices, corrections, markStreet, learn, fetchRest } from "./city.js";
import * as known from "./spots.js";
import * as me from "./you.js";
import * as lore from "./facts.js";
import * as hang from "./hang.js";
import { plan, prefsOf, trackOf, along, topOf, flood, difference, whatIf, overTrips } from "./way.js";
import { COLOURS, lookOf, ART, METALS, RUBBER, STICKERS, RISERS, isBoard, spec, thumb, deckView, sideBits, stickerSign, wheelsNow, metalNow, fits, rollStage, picture as photograph } from "./boards.js";
import { drawSide, rider, stand } from "./side.js";
import * as roll from "./roll.js";
import * as drawer from "./drawer.js";
import * as live from "./live.js";
import * as reports from "./reports.js";
import { showOutside, here as hasOutside } from "./outside.js";
import { dataPanel, openNotes } from "./data.js";
import { closeSheet, isOpen } from "./sheet.js";
import * as store from "../store.js";
import { say } from "../page.js";
import { pieces, rideMetres, QUIET } from "../ride.js";
import { sideView } from "../drawings.js";
import { GROUND, groundOf, pattern, whoSays } from "./paving.js";
import { hoursOf, kindOf, dishes, openNow, TASTES } from "./town.js";
import { distance, reasons, sameRoute } from "../routes.js";

const $ = (id) => document.getElementById(id);
// h("button", { onclick }, "text", element): a small way to write the page.
function h(tag, props = {}, ...inside) {
  const el = document.createElement(tag);
  for (const [key, v] of Object.entries(props)) { if (v === undefined || v === null) continue; if (key === "html") el.innerHTML = v; else if (key === "class") el.className = v; else if (key.startsWith("on")) el[key] = v; else el.setAttribute(key, v); }
  el.append(...inside.flat(Infinity).filter((one) => one !== null && one !== undefined && one !== false)); return el;
}
const text = (html) => h("p", { html });
const chips = (list, now, pick) => h("div", { class: "chips" }, list.map(([id, label]) => h("button", { "aria-pressed": id === now, onclick: () => pick(id) }, label)));

// ---------------------------------------------------------------- what is going on

const S = { home: true, done: null, tab: "find", focus: "skate", shop: "all", hang: "best", edit: null, wrong: "", green: "all", picks: null, bench: "setup", floor: "Bricks", stick: -1, page: false, item: null, kind: "all", taste: 0, mine: "garage", adds: false, offer: null, tune: false, what: null, trips: null, skipped: new Set(), adding: null, head: 0, playing: false, many: 14 };
let you = planner.snap(store.read("place", centre), me.mode()) ?? planner.snap(centre, me.mode()), goal = null, goalName = "", route = null, wave = null;
const ridesOpen = () => S.tab === "you" && S.mine === "rides";
const bottomPanel = drawer.isPhone;
const room = () => bottomPanel() ? { top: 84, bottom: drawer.covers() + 24, left: 40, right: 40 } : { top: 90, bottom: 110, left: 450, right: 60 };
const pitch = (flat = 0) => (shows.tall ? Math.max(52, flat) : flat);
const lookAt = (points, zoom = 17.2, turn = 0, tilt = 0) => { const b = new maplibregl.LngLatBounds(points[0], points[0]); points.forEach((p) => b.extend(p)); map.fitBounds(b, { padding: room(), maxZoom: zoom, bearing: turn, pitch: pitch(tilt), duration: calm ? 0 : 1000 }); };
const far = (at) => metresBetween(you.point, at);

const mePin = marker("You", "pin", { draggable: true }).setLngLat(you.point).addTo(map);
function setYou(at) { you = planner.snap(at, me.mode()) ?? you; mePin.setLngLat(you.point); store.keep("place", you.point); feelRain(); if (goal) findWay(); draw(); }
mePin.on("dragend", () => setYou(mePin.getLngLat().toArray()));
// When it rains where you are, dry places come first by themselves.
let wetNow = false; const feelRain = () => { const was = wetNow; wetNow = live.isWet(you.point); return was !== wetNow; }, rainy = () => shows.rain || wetNow;
// Only when you ask for it, and nobody else hears it.
function findMe() {
  say("Looking for you…");
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const at = [coords.longitude, coords.latitude]; if (!network.nearest(at, 500)) return say("You are outside " + city.name + " right now. Drag “You” to where you want to start.", 7);
    say(""); setYou(at); if (S.page) setPage(false); lookAt([you.point], 16.5);
  }, () => say("Your phone did not say where you are. Drag “You” to the right place.", 7), { enableHighAccuracy: true, timeout: 10000 });
}
const goalPin = marker("There", "pin goal", { draggable: true });
goalPin.on("dragend", () => { const at = goalPin.getLngLat().toArray(); go(at, known.nameNear(at)); });
const ring = marker("", "ring"), addPin = marker("New spot", "pin add", { draggable: true });
const board = marker("", "board", { rotationAlignment: "map", pitchAlignment: "map" });
// On the map you ride what is in your garage.
function dress() { const one = me.gear(), el = board.getElement(); if (isBoard(one)) el.replaceChildren(deckView(one, me.kilometres(one))); else el.innerHTML = '<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="11" fill="' + lookOf(one).main + '" stroke="#fff8e8" stroke-width="2.5"/><path d="M8 15L13 7L18 15" fill="none" stroke="#fff8e8" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>'; }

// ---------------------------------------------------------------- pieces that come back everywhere

const paves = (paving) => ({ decorative: "patterned paving", sealed: "asphalt or concrete", unknown: "unknown ground" }[paving] ?? (paving ? paving.replaceAll("_", " ") : "unknown ground"));
function picture(spot) {
  const [own] = lore.photos(spot.id); if (own) return h("img", { class: "pic", src: own.url, alt: "Your photo", loading: "lazy" });
  if (spot.stair != null) return fromAbove(spot.stair);
  if (spot.photo != null) return fromAbove(spot.photo);
  if (spot.kind === "hill") { const z = spot.heights, low = z.at(-1), path = z.map((v, n) => ((n / (z.length - 1)) * 160).toFixed(1) + " " + (84 - ((v - low) / spot.drop) * 62).toFixed(1)).join("L"); const box = h("div", { class: "pic", html: '<svg viewBox="0 0 160 100" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true"><rect width="160" height="100" fill="#171a21"/><path d="M0 100L' + path + 'L160 100Z" fill="' + groundOf(spot.paving).colour + '"/><path d="M' + path + '" fill="none" stroke="#ff8a5c" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>' }); return box; }
  return h("i", { class: "pic", style: "background-image:url(" + pattern(groundOf(spot.paving ?? (spot.kind === "park" ? "concrete" : after.paving(network.nearest(spot.at, 60)?.street ?? 0)))).toDataURL() + ")" });
}
const about = (spot) => spot.kind === "hill" ? spot.drop.toFixed(1) + " m down in " + distance(spot.metres) + ", " + paves(spot.paving)
  : spot.kind === "smooth" ? distance(spot.metres) + " of " + paves(spot.paving) : spot.kind === "ledge" ? spot.what + ", " + spot.h + " cm high, " + Math.round(spot.l) + " m" + (spot.others.length ? ", and " + spot.others.length + " more" : "")
  : spot.kind === "stairs" ? (spot.sure ? "" : "About ") + spot.steps + (spot.steps === 1 ? " step" : " steps") + (spot.tall ? ", " + spot.tall.toFixed(1) + " m high" : "") + (spot.rail ? ", with a rail" : "")
  : spot.kind === "cover" ? spot.what + ", " + (spot.ring ? spot.m + " m²" : spot.m + " m long") + ", " + paves(spot.paving)
  : spot.kind === "own" ? spot.what + (spot.note ? ": " + spot.note : "") : spot.what;
const badge = (spot) => h("span", { class: "mark" + (spot.kind === "own" || spot.p > 0.7 ? " good" : spot.p < 0.3 ? " bad" : "") }, known.verdict(spot));
const spotItem = (spot, from) => h("button", { class: "item", onclick: () => open({ spot }) }, picture(spot), h("span", {}, h("strong", {}, spot.name), about(spot), h("br"), badge(spot), " ", h("small", {}, distance(Array.isArray(from) ? metresBetween(from, spot.at) : far(spot.at)))));
const shot = (ref) => { const [one] = lore.photos(ref); return one ? h("img", { class: "pic", src: one.url, alt: "Your photo" }) : null; }, bare = (ref) => (lore.photos(ref).length ? null : "grid-template-columns:1fr;grid-template-rows:auto");
const placeItem = (place, from) => h("button", { class: "item", style: bare(place.o), onclick: () => open({ places: [place] }) }, shot(place.o), h("span", {}, h("strong", {}, place.name ?? kindOf(place)), (dishes(place) || kindOf(place)) + ". " + hoursOf(place), h("br"), h("small", {}, distance(from ? metresBetween(from, place.at) : far(place.at)))));
const worth = (spot) => (spot.p ** 1.5) * Math.exp(-far(spot.at) / 1300) * (spot.kind === "own" ? 3 : 1) * (me.likes(spot.kind) ? 1 : 0.2) * (rainy() ? (isDry(spot) ? 4 : 0.15) : 1);
const dry = new Map(), isDry = (spot) => { if (spot.kind === "cover") return true; if (!dry.has(spot.id)) dry.set(spot.id, known.all().some((one) => one.kind === "cover" && metresBetween(one.at, spot.at) < 25)); return dry.get(spot.id); };
const spotsNow = () => known.all().filter((one) => S.kind === "all" ? (one.p > 0.3 || one.kind === "own") && !known.isNeed(one) : S.kind === "good" ? known.said.get(one.id)?.value === "good" || one.kind === "own" : one.kind === S.kind).sort((a, b) => worth(b) - worth(a));
// The three things you can do with anything on the map, always in this order.
const actions = (at, name, extra) => h("div", { class: "row grow" }, h("button", { class: "main", onclick: () => go(at, name) }, "Go here"), extra, h("button", { onclick: () => report(at, name) }, "Report"), h("button", { onclick: (event) => copy(event.target, extra?.link ?? at[1].toFixed(6) + ", " + at[0].toFixed(6)) }, extra?.link ? "Copy link" : "Copy place"));
async function copy(button, what) { const was = button.textContent; try { await navigator.clipboard.writeText(what); button.textContent = "Copied"; } catch { button.textContent = "Can’t copy here"; } setTimeout(() => { button.textContent = was; }, 1600); }
const greenName = (one) => one.n ?? (one.k === "pitch" ? (one.sport === "fitness" ? "Outdoor gym" : (one.sport ? one.sport.split(";")[0].replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()) + " court" : "Sports court")) : one.k === "park" ? "Small park" : "Playground");
const greenItem = (one) => h("button", { class: "item", style: bare(one.o), onclick: () => open({ green: one, at: one.at }) }, shot(one.o), h("span", {}, h("strong", {}, greenName(one)), one.k === "park" ? "Park, " + (one.m > 9999 ? (one.m / 10000).toFixed(1) + " hectares" : one.m + " m²") : known.nameNear(one.at), h("br"), h("small", {}, distance(far(one.at)))));
// Everything about one place that you can see and add to.
const OSM = /(node|way|relation)\/(\d+)$/;
function info(ref, kind, one, about) {
  const all = lore.rows(ref, kind, one), have = all.filter((row) => row.value !== null), open_ = all.filter((row) => row.value === null), mine = lore.added(ref), list = lore.photos(ref), osm = ref.match(OSM);
  const say = (key, v) => { lore.set(ref, key, v, about); S.edit = null; hang.forget(); draw(); };
  const pickRow = (row) => h("div", { class: "ask" }, h("span", {}, row.label), h("div", { class: "chips" }, row.answers.map((v) => h("button", { "aria-pressed": row.value === v, onclick: () => say(row.key, mine[row.key] === v ? null : v) }, v))));
  const file = h("input", { type: "file", accept: "image/*", multiple: "", hidden: "", onchange: async () => { S.wrong = ""; for (const each of file.files) { try { await lore.addPhoto(ref, each); } catch (error) { S.wrong = error.message; } } draw(); } });
  return [h("h2", {}, "Photos"), h("div", { class: "shots" }, list.map((shot) => h("figure", {}, h("a", { href: shot.url, target: "_blank" }, h("img", { src: shot.url, alt: "Your photo from " + shot.date })), h("button", { "aria-label": "Remove this photo", onclick: async () => { await lore.removePhoto(ref, shot.id); draw(); } }, "×"))), h("button", { class: "add-shot", onclick: () => file.click() }, h("b", {}, "+"), list.length ? "Add more" : "Add photos"), file), S.wrong ? text(esc(S.wrong)) : null,
    all.length ? h("h2", {}, "What we know (" + have.length + " of " + all.length + ")") : null,
    have.length ? h("div", { class: "known" }, have.map((row) => S.edit === row.key ? pickRow(row) : h("button", { onclick: () => { S.edit = row.key; draw(); } }, h("span", {}, row.label), h("strong", {}, row.value), h("small", {}, { you: "You", friend: "Friend", map: "Map" }[row.from])))) : null,
    open_.length ? [h("h2", {}, "Can you fill this in?"), h("div", { class: "asks" }, open_.map(pickRow))] : null,
    lore.friend(ref).note ? text("<b>A friend:</b> " + esc(lore.friend(ref).note)) : null, lore.friend(ref).gone && !mine.gone ? text("<b>A friend says it’s not there.</b>") : null,
    h("textarea", { placeholder: "Anything else people should know?", "aria-label": "Note", maxlength: 600, onchange: (event) => { lore.set(ref, "note", event.target.value.trim(), about); } }, mine.note ?? ""),
    h("div", { class: "row grow" }, h("button", { "aria-pressed": !!mine.gone, onclick: () => say("gone", mine.gone ? null : true) }, mine.gone ? "You said it’s gone" : "It’s not there"), osm ? h("button", { onclick: () => window.open("https://www.openstreetmap.org/edit?" + osm[1] + "=" + osm[2], "_blank", "noopener,noreferrer") }, "Fix it for everybody") : null),
    h("small", {}, "What you add stays in this browser." + (osm ? " “Fix it for everybody” opens OpenStreetMap, where you change it under your own name." : ""))];
}
const thingAbout = (one) => { if (one.k === "hangout") return one.what; const free = lore.rows(one.o, one.k, one).find((row) => row.key === "free")?.value, now = one.t.opening_hours ? hoursOf({ hours: one.t.opening_hours }) : ""; return [free ? (free === "Yes" ? "Free" : free.replace(/^No/, "Costs money")) : "", hang.free(one) ? "" : "Customers only", now].filter(Boolean).join(". ") || (one.t.name ? hang.THINGS[one.k][0] : "Nobody added details yet"); };
const needWords = ({ seats, dry, toilet, water, food }) => [seats ? seats + (seats === 1 ? " seat" : " seats") : null, ...[["dry", dry, 120], ["toilet", toilet, 600], ["water", water, 600], ["food", food, 300]].map(([word, what, most]) => (what && what.far <= most ? word + " " + (what.far < 15 ? "right here" : distance(what.far)) : null))].filter(Boolean).join(", ");
const signOf = (k) => { const [colour, d] = SIGNS[k]; return h("i", { class: "sign", style: "background:" + colour, html: d === "WC" ? "WC" : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>' }); };
const thingName = (one) => (one.k === "hangout" ? one.name : one.t?.name ?? hang.THINGS[one.k][0] + " " + known.nameNear(one.at).replace(/^Near /, "near "));
const openThing = (one) => open(one.mine ? { spot: one.mine } : { thing: one, at: one.at });
const thingItem = (one) => h("button", { class: "item thing", onclick: () => openThing(one) }, shot(one.o) ?? signOf(one.k), h("span", {}, h("strong", {}, thingName(one)), thingAbout(one), h("br"), one.has ? h("small", {}, needWords(/benches$/.test(one.what) ? { ...one.has, seats: 0 } : one.has), h("br")) : null, h("small", {}, distance(far(one.at)) + " away")));
const around = (at, not) => {
  const eat = town.places.filter((one) => one.k === "eat" && one !== not && metresBetween(one.at, at) < 300).sort((a, b) => (openNow(b.hours)?.open ? 1 : 0) - (openNow(a.hours)?.open ? 1 : 0) || metresBetween(a.at, at) - metresBetween(b.at, at)).slice(0, 3);
  const near = known.all().filter((one) => one !== not && one.p > 0.45 && metresBetween(one.at, at) < 500).sort((a, b) => metresBetween(a.at, at) - metresBetween(b.at, at)).slice(0, 3);
  return [near.length ? h("h2", {}, "Skate around here") : null, near.length ? h("div", { class: "list" }, near.map((one) => spotItem(one, at))) : null, eat.length ? h("h2", {}, "Eat around here") : null, eat.length ? h("div", { class: "list" }, eat.map((one) => placeItem(one, at))) : null];
};
const answers = (spot, done) => h("div", { class: "answers" }, known.ANSWERS.map(([id, label]) => h("button", { class: id === "good" ? "main" : "", "aria-pressed": id !== "good" && known.said.get(spot.id)?.value === id ? "true" : null, onclick: () => { known.say(spot, id); dots(); done(); } }, label)));

// ---------------------------------------------------------------- reports, and what goes on in the city

const report = (at, place) => { const one = reports.create({ at, place }); open({ report: one, at }); };
// For when you walk or stand somewhere without recording a ride.
function flagHere() {
  say("Looking for you…");
  navigator.geolocation.getCurrentPosition(({ coords }) => { say(""); const at = [coords.longitude, coords.latitude], one = reports.create({ at, place: known.nameNear(at), accuracy: Math.round(coords.accuracy) }); open({ report: one, at }); },
    () => say("Your phone did not say where you are. Tap the place on the map, and then Report.", 8), { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
}
const reportItem = (one) => { const at = one.at; return h("button", { class: "item thing", onclick: () => open({ report: one, at }) }, h("i", { class: "sign", style: "background:" + SIGNS.flag[0], html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + SIGNS.flag[1] + '"/></svg>' }), h("span", {}, h("strong", {}, reports.name(one)), one.place, h("br"), h("small", {}, reports.when(one)))); };
function reportPanel() {
  const all = [...reports.list].reverse(), bare = all.filter(reports.isBare), told = all.filter((one) => !reports.isBare(one));
  let packed = null; const share = h("button", { class: "main", disabled: "", onclick: () => reports.send(packed).catch((error) => say("Sharing did not work: " + error.message, 8)) }, "Share them");
  if (all.length) reports.pack().then((made) => { packed = made; share.disabled = false; }).catch(store.trouble.tell);
  return [h("h1", {}, "Your reports"), all.length ? null : text("See loose bricks, glass or a great spot? Flag it. One tap is enough, and you can say more if you have time."), h("div", { class: "row grow" }, h("button", { class: all.length ? "" : "main", onclick: flagHere }, "Flag where I am"), all.length ? share : null),
    bare.length ? [h("h2", {}, "Only a flag so far"), h("div", { class: "list" }, bare.map(reportItem))] : null, told.length ? [h("h2", {}, "Told"), h("div", { class: "list" }, told.map(reportItem))] : null,
    all.length ? h("small", {}, "Sharing makes one file with the exact places, your notes and your photos. You choose who gets it. Is one of them at your own door? Remove it first.") : null];
}
const sky = () => { const says = [live.rainSays(you.point), live.windSays()].filter(Boolean); return says.length ? h("p", { class: "sky" }, says.join(". ") + "." + (wetNow ? " Dry places come first." : ""), " ", h("small", {}, live.age())) : null; };
function paintWorks() {
  const shown = live.works(); S.works = shown;
  drawn("works", shown.flatMap((one, n) => { const on = live.isOn(one) ? 1 : 0.45; return [point(one.at, { n, on, sign: one.k }), ...(one.closed ?? []).map((line) => lineOf(line, { on }))]; }));
}
const dryWay = () => { const says = live.whenToLeave(route.points, route.line.seconds); return says ? h("p", { class: "sky" }, says) : null; };
const onTheWay = () => { const label = (one) => live.title(one) + known.nameNear(one.at), met = live.onTheWay(route.line.line).filter((one, n, all) => all.findIndex((other) => label(other) === label(one)) === n); return met.length ? h("div", { class: "known" }, met.slice(0, 3).map((one) => h("button", { onclick: () => open({ notice: one, at: one.at }) }, h("span", {}, live.title(one) + " on your way"), h("strong", {}, known.nameNear(one.at).replace(/^Near /, ""))))) : null; };

// ---------------------------------------------------------------- one thing, opened

const DETAIL = {
  spot({ spot }) {
    const link = known.linkTo(spot), extra = spot.kind === "own" ? h("button", { onclick: () => { known.removeOwn(spot.id); dots(); close(); } }, "Remove") : known.said.has(spot.id) ? h("button", { onclick: () => { known.say(spot, null); dots(); draw(); } }, "Undo answer") : null;
    const row = actions(spot.at, spot.name, extra); row.lastChild.textContent = "Copy link"; row.lastChild.onclick = (event) => copy(event.target, link);
    const photo = photoAt(spot.at);
    return [h("h1", {}, spot.name), h("p", {}, badge(spot), " ", about(spot) + "."), spot.wet ? text("<b>There is water right behind it.</b>") : null, h("div", { class: "big" }, picture(spot)), row,
      spot.kind === "own" ? (spot.secret ? text("Secret: it is left out when you save a list to share.") : null) : [h("h2", {}, "Do you know it?"), answers(spot, draw)],
      info(spot.id, known.isNeed(spot) ? { Toilet: "toilet", "Water tap": "water", "Place to sit": "seat", "Dry place": "hangplace" }[spot.what] : spot.kind, spot, { at: spot.at, name: spot.name }), h("h2", {}, spot.x ? "Why the map thinks so" : ""),
      spot.x ? h("div", { class: "bars" }, Object.entries(known.LOOKS).filter(([key]) => key !== "dry" && !(key === "size" && spot.kind === "stairs")).map(([key, label]) => [h("span", {}, label), h("i", { style: "--v:" + Math.round(spot.x[key] * 100) + "%" })])) : null,
      photo ? [h("div", { class: "big" }, photo.element), h("small", {}, photo.says)] : null, ...around(spot.at, spot), spot.photo != null || spot.stair != null ? h("small", {}, "From above: " + creditOf("aerial")) : null];
  },
  places({ places }) {
    const one = places[0];
    return [h("h1", {}, places.length === 1 ? one.name ?? kindOf(one) : places.length + " places in here"),
      ...(places.length === 1 ? [text(esc((dishes(one) ? dishes(one) + ", " : "") + kindOf(one)) + "<br>" + esc(hoursOf(one)))] : [h("div", { class: "list" }, places.map((p) => placeItem(p)))]),
      actions(one.at, one.name ?? kindOf(one), places.length === 1 && /^https?:\/\//.test(one.website ?? "") ? h("button", { onclick: () => window.open(one.website, "_blank", "noopener,noreferrer") }, "Website") : null), places.length === 1 ? info(one.o, one.k, one, { at: one.at, name: one.name ?? kindOf(one) }) : null, ...around(one.at, one), h("small", {}, "© OpenStreetMap contributors, " + town.date)];
  },
  street({ street: i, at }) {
    const s = slopes[i], photo = photoAt(at), state = ["Nobody knows the paving.", "Guessed from similar streets.", "Said by a mapper.", "Felt by you."][after.state[i]], choice = choices.get(i), fixed = corrections.get(i);
    const mark = (change) => markStreet(i, change).then(() => { if (goal) findWay(); draw(); }).catch((error) => say("Could not save this: " + error.message, 8));
    return [h("h1", {}, network.name(i) ?? "A path without a name"), h("div", { class: "facts" }, h("div", {}, h("strong", {}, after.value[i].toFixed(1)), "roughness, 0 to 10"), s ? h("div", {}, h("strong", {}, Math.abs(s.g).toFixed(0) + "%"), "steepest") : null),
      text(esc(state + " Paving: " + paves(after.paving(i)) + (fixed ? ", as you said. " : ". ") + whoSays(map, at))), actions(at, network.name(i) ?? "there", h("button", { onclick: () => startAdding(at) }, "Add a spot")),
      h("h2", {}, "On your way?"), chips([["prefer", "Love it"], ["avoid", "Rather not"], ["never", "Never"]], choice, (id) => mark({ choice: id === choice ? null : id })),
      h("details", {}, h("summary", {}, "Is the paving wrong?"), chips(["asphalt", "concrete_slabs", "tiles", "bricks", "cobbles", "gravel", "dirt", "grass"].map((id) => [id, paves(id)]), fixed, (id) => mark({ paving: id === fixed ? null : id }))), photo ? [h("div", { class: "big" }, photo.element), h("small", {}, photo.says)] : null, ...around(at)];
  },
  green({ green, at }) { return [h("h1", {}, greenName(green)), text(esc(known.nameNear(at)) + (green.k === "park" ? ". " + (green.m / 10000).toFixed(1) + " hectares." : ".")), actions(at, greenName(green), h("button", { onclick: () => startAdding(at) }, "Add a spot")), info(green.o, "green", green, { at, name: greenName(green) }), ...around(at)]; },
  thing({ thing: one, at }) {
    const has = one.has ?? hang.needs(at), near = [["toilet", has.toilet], ["water", has.water], ["hangplace", has.dry, "Dry place"], [null, has.food]].filter(([k, what]) => what && what.far < 1500 && what.one !== one && k !== one.k);
    return [h("h1", {}, thingName(one)), text(esc(thingAbout(one)) + ".<br>" + esc(known.nameNear(at)) + "."), one.k === "hangout" && lore.photos(one.o)[0] ? h("div", { class: "big" }, shot(one.o)) : null, actions(at, thingName(one)), h("h2", {}, "What is around"), h("div", { class: "known" }, has.seats ? h("div", {}, h("span", {}, "Places to sit"), h("strong", {}, String(has.seats))) : null, near.map(([k, what, label]) => h("button", { onclick: () => k === null ? open({ places: [what.one] }) : what.one.kind ? open({ spot: what.one }) : openThing(what.one) }, h("span", {}, k === null ? what.one.name : label ?? hang.THINGS[k][0]), h("strong", {}, what.far < 15 ? "Right here" : distance(what.far))))), info(one.o, one.k, one, { at, name: thingName(one) }), ...around(at).slice(0, 2), h("small", {}, one.src === "city" ? "From " + cityCredit : "© OpenStreetMap contributors, " + town.date)];
  },
  report({ report: one }) {
    return [h("h1", {}, reports.name(one)), h("p", {}, h("span", { class: "mark" }, "Not checked yet"), " " + one.place + ", " + reports.when(one) + "."), one.late > 10 ? h("small", {}, "There was no GPS for " + one.late + " seconds, so the place can be off.") : null, h("small", {}, "Saved. Add as much as you like."),
      ...reports.form(one, () => draw()), h("div", { class: "row grow" }, h("button", { class: "main", onclick: close }, "Done"), h("button", { onclick: () => reports.remove(one).then(close).catch(store.trouble.tell) }, "Remove"))];
  },
  notice({ notice: one, at }) {
    return [h("h1", {}, live.title(one)), h("p", {}, h("span", { class: "mark" + (live.isOn(one) ? " bad" : "") }, live.whenSays(one)), " " + known.nameNear(at) + "."), one.what ? text(esc(one.what) + ".") : null, one.says.length ? h("div", { class: "known" }, one.says.map((words) => h("div", {}, words))) : null,
      h("small", {}, "These notices are made for cars. Often you can still pass on foot."), h("small", {}, "From " + (one.by || "the road owner") + ", through NDW.")];
  },
  point({ at, shared }) { return [h("h1", {}, shared ? shared.name : "A place on the map"), shared ? text(esc(shared.what + (shared.note ? ": " + shared.note : "")) + "<br><small>Somebody shared this with you.</small>") : text(at[1].toFixed(5) + ", " + at[0].toFixed(5)),
    actions(at, shared?.name ?? "there", h("button", { onclick: () => { if (shared) { const spot = known.addOwn({ ...shared, from: "a friend" }); dots(); open({ spot }); } else startAdding(at); } }, shared ? "Keep it" : "Add a spot")), ...around(at)]; },
};
const detail = (item) => DETAIL[["spot", "places", "green", "thing", "report", "notice"].find((kind) => item[kind]) ?? (item.street !== undefined ? "street" : "point")](item);
function open(item) {
  if (roll.isRolling() || !item) return; S.done = null; drawer.settle("half");
  S.item = item; S.adding = null; S.edit = null; S.wrong = ""; addPin.remove(); if (S.page) setPage(false, true);
  const at = item.spot?.at ?? item.places?.[0].at ?? item.at, spot = item.spot;
  ring.setLngLat(at).addTo(map); drawn("spot", (spot?.lines ?? []).map((l) => lineOf(l)));
  lookAt([at, ...(spot?.lines ?? []).flat()], spot?.kind === "ledge" ? 18 : 17, spot?.kind === "hill" ? bearing(spot.start, spot.end) : 0, spot?.kind === "hill" ? 45 : 0);
  S.roll = spot?.kind === "hill" && !calm ? { points: streets.measured(spot.line), m: 0 } : null; board.remove(); draw(true);
}
function close() { S.item = null; S.done = null; S.adding = null; S.roll = null; ring.remove(); addPin.remove(); board.remove(); drawn("spot", []); draw(true); }

// ---------------------------------------------------------------- your own spots

function startAdding(at) { S.item = null; ring.remove(); if (S.page) setPage(false, true); S.adding = { at: at ?? map.getCenter().toArray(), what: S.tab === "find" && S.focus === "hang" ? { water: "Water tap", seat: "Place to sit", table: "Place to sit", dry: "Dry place", hangplace: "Dry place" }[S.hang] ?? "Toilet" : "Ledge", name: "", note: "", secret: false }; addPin.setLngLat(S.adding.at).addTo(map); if (!at) { S.adding.at = map.unproject([bottomPanel() ? innerWidth / 2 : (innerWidth + 400) / 2, bottomPanel() ? innerHeight * 0.3 : innerHeight / 2]).toArray(); addPin.setLngLat(S.adding.at); } draw(true); }
addPin.on("dragend", () => { if (S.adding) S.adding.at = addPin.getLngLat().toArray(); });
const addForm = () => { const a = S.adding; return [h("button", { class: "back", onclick: close }, "← Back"), h("h1", {}, "A new spot"), text("Drag the white pin to the right place."), chips(known.OWN.map((one) => [one, one]), a.what, (one) => { a.what = one; draw(); }),
  h("input", { placeholder: "Name", value: a.name, "aria-label": "Name", maxlength: 80, oninput: (event) => { a.name = event.target.value; } }), h("textarea", { placeholder: "What should people know?", "aria-label": "Note", maxlength: 600, oninput: (event) => { a.note = event.target.value; } }, a.note),
  h("label", { class: "check" }, Object.assign(h("input", { type: "checkbox", onchange: (event) => { a.secret = event.target.checked; } }), { checked: a.secret }), "Secret spot, leave it out of shared lists"), h("button", { class: "main", onclick: () => { const spot = known.addOwn(a); hang.forget(); dots(); open({ spot }); } }, "Save this spot")]; };
const shareList = () => { const list = known.shareable((id) => [lore.added(id).note, lore.inWords(id)].filter(Boolean).join(". ")), secret = new Set(known.own.map((one) => one.id)); return { ...list, features: [...list.features, ...lore.shared(secret)] }; };
const listTools = () => { const file = h("input", { type: "file", accept: ".kml,.gpx,.geojson,.json", hidden: "", onchange: async () => { const one = file.files[0]; if (!one) return; try { const words = await one.text(), n = known.readList(words, one.name); let told = 0; try { told = lore.take(JSON.parse(words).features ?? []); } catch { /* not GeoJSON */ } dots(); S.kind = n ? "own" : S.kind; dots(); S.told = n + " spots added from " + one.name + (told ? ", and facts about " + told + (told === 1 ? " place" : " places") : "") + "."; } catch (error) { S.told = error.message; } draw(); } });
  return h("div", { class: "row grow" }, h("button", { onclick: () => startAdding() }, "Add a spot"), h("button", { onclick: () => file.click() }, "Open a list"), h("button", { onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(shareList())], { type: "application/geo+json" })), download: "skate-spots.geojson" }); a.click(); } }, "Save my list"), file); };

// ---------------------------------------------------------------- the way

function go(at, name) { const spot = planner.snap(at, me.mode()); if (!spot) { S.told = "That is too far from any street I know."; draw(); return; } drawer.settle("half"); goal = spot; goalName = name; S.tab = "go"; dots(); S.item = null; S.done = null; S.adding = null; S.roll = null; ring.remove(); addPin.remove(); drawn("spot", []); if (S.page) setPage(false, true); findWay(true); draw(true); }
function findWay(look) {
  const made = plan(you, goal, me.active()); wave = null; streets.wave = -1; board.remove(); S.playing = false; S.head = 0;
  goalPin.setLngLat(goal.point).addTo(map);
  if (!made.yours) { route = { none: made.problem ?? (made.blockedBy?.includes("marked") ? "The only ways go through a street you marked as never." : "Your wishes and wheels close every way. Allow steeper streets, or take something with bigger wheels.") }; streets.setRoute(null); streets.setGhost(null); S.what = null; drawn("others", []); return; }
  route = { ...trackOf(made.yours), line: made.yours, short: made.shortest, strength: made.strength ?? 1 };
  streets.grow = 1; streets.setRoute(route.points, route.rough); streets.setGhost(sameRoute(made.yours, made.shortest) ? null : made.shortest.line);
  if (look) lookAt(made.yours.line);
  askWhatIf();
}
function hideWay() { stopWhat(); drawn("others", []); streets.setRoute(null); streets.setGhost(null); goalPin.remove(); streets.wave = -1; wave = null; }
function drawShakes(canvas) {
  const w = canvas.clientWidth, t = canvas.clientHeight, d = devicePixelRatio || 1; if (!w) return; canvas.width = w * d; canvas.height = t * d; const pen = canvas.getContext("2d"); pen.scale(d, d);
  beats.forEach((beat, k) => { if (!k || beat.shake == null) return; const x = (beats[k - 1].t / whole) * w, tall = Math.max(1.5, Math.min(1, beat.shake / 9) * (t / 2 - 2)); pen.fillStyle = beat.t <= S.head ? "#ffc52e" : "#69717e"; pen.fillRect(x, t / 2 - tall, Math.max(1.2, (beat.t / whole) * w - x - 0.8), tall * 2); });
  pen.fillStyle = "#fff"; pen.fillRect((S.head / whole) * (w - 3), 0, 3, t);
}
let strip = null;             // the drawing in the panel that can be dragged
const dragStrip = (paint, ride) => { const canvas = h("canvas", { class: "side", tabindex: 0, "aria-label": "Drag to move along" }), end = () => (ridesOpen() ? whole : route.metres), to = (event) => { const b = canvas.getBoundingClientRect(); S.playing = false; step(Math.max(0, Math.min(1, (event.clientX - b.left) / b.width)) * end()); };
  canvas.onpointerdown = (event) => { canvas.setPointerCapture(event.pointerId); to(event); }; canvas.onpointermove = (event) => { if (event.buttons) to(event); }; canvas.onkeydown = (event) => { const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (way) { event.preventDefault(); S.playing = false; step(Math.max(0, Math.min(end(), S.head + (way * end()) / 40))); } }; strip = { canvas, paint: () => paint(canvas) }; requestAnimationFrame(() => strip?.paint()); return ride ? h("div", { class: "scene" }, canvas, ride) : canvas; };
const routeStrip = () => { const ride = rider(me.gear()); return dragStrip((canvas) => stand(ride, drawSide(canvas, route, 46), S.head), ride); };
let turned = 0;
function step(head) {
  S.head = head; let here;
  if (ridesOpen()) { let k = beats.findIndex((beat) => beat.t >= head); if (k < 0) k = beats.length - 1; const b = beats[k], a = beats[Math.max(0, k - 1)], part = b.hole || a === b ? 1 : (head - a.t) / (b.t - a.t || 1); here = { at: [a.at[0] + (b.at[0] - a.at[0]) * part, a.at[1] + (b.at[1] - a.at[1]) * part], turn: b.hole ? turned : bearing(a.at, b.at), street: b.street }; streets.ride = head; map.triggerRepaint(); }
  else here = along(route, head);
  turned += (((here.turn - turned + 540) % 360) - 180) * 0.25; board.setLngLat(here.at).setRotation(turned).addTo(map); strip?.paint();
  const now = $("now"); if (now && here.street >= 0) now.innerHTML = esc(network.name(here.street) ?? "Path") + ": " + (ridesOpen() ? before.value[here.street].toFixed(1) + " → <b>" + after.value[here.street].toFixed(1) + "</b>" : "roughness <b>" + after.value[here.street].toFixed(1) + "</b>");
  return here;
}
function play(on) { if (on && ridesOpen() && !beats.length) return; S.playing = on; if (on && S.head >= (ridesOpen() ? whole : route.metres) - 0.1) S.head = 0; if (on) map.easeTo({ center: step(S.head).at, zoom: 16, pitch: pitch(45), padding: { left: 0, right: 0, top: 0, bottom: 0 }, duration: calm ? 0 : 800 }); S.began = performance.now(); draw(); }
const facts = (track, line) => h("div", { class: "facts" }, h("div", {}, h("strong", {}, distance(track.metres)), Math.round(line.seconds / 60) + " min"), h("div", {}, h("strong", {}, line.rough.toFixed(1)), "roughness"), h("div", {}, h("strong", {}, track.climb === null ? "?" : Math.round(track.climb) + " m"), "uphill"), h("div", {}, h("strong", {}, Math.round(topOf(track)) + "%"), "steepest"));

const why2 = (one) => (sameRoute(one.line, one.short) ? "" : reasons(one.line, one.short)[0]);

// ---------------------------------------------------------------- routes you keep

const kept = await store.all("routes");
async function keepWay() {
  const mode = me.mode(), { hills, fresh, near, ...prefs } = prefsOf(me.active(), mode);
  const one = { id: crypto.randomUUID(), saved: Date.now(), mode, from: { name: known.nameNear(you.point), point: you.point }, to: { name: goalName, point: goal.point }, metres: route.metres, line: route.line.line, prefs };
  try { await store.save("routes", one); kept.push(one); draw(); say("Kept. You find it here when you start a new way.", 4); } catch (error) { say("Could not keep this: " + error.message, 8); }
}
const keptWays = () => kept.length ? [h("h2", {}, "Ways you kept"), h("div", { class: "known" }, [...kept].reverse().map((one) => h("div", { class: "ride" }, h("button", { onclick: () => { setYou(one.from.point); go(one.to.point, one.to.name); } }, one.to.name + ", " + distance(one.metres)), h("button", { "aria-label": "Remove the way to " + one.to.name, onclick: async () => { await store.remove("routes", one.id); kept.splice(kept.indexOf(one), 1); draw(); } }, "×"))))] : null;

// ---------------------------------------------------------------- riding

const drawRides = (list) => { const lines = list.flatMap((ride) => { const { ridden, missed } = pieces({ ...ride, points: ride.points.map((point) => ({ time: 0, ...point })) }); return [...ridden.map((line) => lineOf(line, { colour: "#ffc52e" })), ...missed.map((line) => lineOf(line, { colour: "#69717e" }))]; }); drawn("others", lines); const all = list.flatMap((ride) => ride.points.map((point) => [point.lng, point.lat])); if (all.length) { if (S.page) setPage(false); lookAt(all, 16.5); } };
const showRide = (ride) => drawRides([ride]);
function startRoll() {
  if (roll.isRolling()) return;
  if (goal && S.tab !== "go") { goal = route = null; hideWay(); }   // an old way you were not looking at
  S.playing = false; S.item = S.adding = S.done = S.roll = null; stopWhat(); ring.remove(); addPin.remove(); drawn("spot", []); drawn("others", []); $("tip").hidden = true; if (S.page) setPage(false, true);
  const size = felt.size; let first = true;
  roll.start({ gear: me.gear(), way: () => (goal && route && !route.none ? route : null),
    flag(ride, quiet) { const here = ride.points.at(-1); if (!here) return say("Still waiting for GPS, so I don’t know where this is yet.", 5); const at = [here.lng, here.lat]; reports.flag({ at, place: known.nameNear(at), ride: ride.id, accuracy: Math.round(here.accuracy), late: Math.round(quiet) }); },
    moved(ride) {
      const here = ride.points.at(-1); if (!here) return; const at = [here.lng, here.lat], last = ride.points.at(-2);
      // The way starts where you really are, not where the pin was.
      if (first) { first = false; mePin.remove(); if (goal && far(at) > 40) { const real = planner.snap(at, me.mode()); if (real) { you = real; findWay(); } } }
      if (last) turned = bearing([last.lng, last.lat], at);
      board.setLngLat(at).setRotation(turned).addTo(map);
      drawn("spot", pieces(ride).ridden.map((line) => lineOf(line)));
      map.easeTo({ center: at, zoom: Math.max(map.getZoom(), 16), padding: { top: 0, left: 0, right: 0, bottom: $("roll").offsetHeight }, duration: calm ? 0 : 800 });
    },
    done(ride) {
      map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 }); board.remove(); drawn("spot", []); goal = route = null; hideWay(); mePin.addTo(map);
      if (ride) { rides.push(ride); learn(); you = planner.snap([ride.points.at(-1).lng, ride.points.at(-1).lat], me.mode()) ?? you; mePin.setLngLat(you.point); S.done = { ride, fresh: felt.size - size, note: "" }; showRide(ride); }
      dots(); draw(true);
    } }).catch((error) => { console.error(error); say("Recording did not start: " + error.message, 10); });
}
const arrived = () => {
  const { ride, fresh } = S.done, flags = reports.list.filter((one) => one.ride === ride.id), { missed, seconds } = pieces(ride), one = me.gear(), minutes = Math.max(1, Math.round((ride.points.at(-1).time - ride.points[0].time) / 60000));
  const way = (value, label) => h("button", { "aria-pressed": ride.riding === value, onclick: () => { ride.riding = ride.riding === value ? null : value; store.save("rides", ride).catch(store.trouble.tell); draw(); } }, label);
  return [h("h1", {}, "Nice one."), text(esc(distance(rideMetres(ride)) + " in " + minutes + " min on " + one.name + ".")),
    seconds >= QUIET ? text("Your phone recorded nothing for " + roll.span(seconds) + (missed.length > 1 ? ", in " + missed.length + " pieces" : "") + ". On the map that is grey.") : null,
    text(fresh > 0 ? "You felt <b>" + fresh + "</b> piece" + (fresh === 1 ? "" : "s") + " of street for the first time." : "The ride is saved on this phone."),
    flags.length ? h("button", { onclick: () => setMine("reports") }, "You flagged " + flags.length + (flags.length === 1 ? " place" : " places") + ". Say more, or share") : null,
    isBoard(one) ? h("div", { class: "row grow", role: "group", "aria-label": "How did you stand?" }, way("usual", "My usual stance"), way("switch", "Rode switch")) : null,
    h("div", { class: "row grow" }, h("button", { class: "main", onclick: () => { S.home = true; setTab("find"); } }, "Done"), h("button", { onclick: () => setMine("rides") }, "What it changed")),
    h("button", { onclick: () => openNotes(me.mode(), ride).catch(store.trouble.tell) }, "How was it? Leave a note for the maker")];
};

// ---------------------------------------------------------------- the five sections: what is in the panel, and what is on the page

const moved = () => [...felt.keys()].map((i) => ({ i, name: network.name(i), was: before.value[i], is: after.value[i], metres: network.length[i] })).filter((one) => one.name);
const byName = () => [...moved().reduce((m, one) => m.set(one.name, [...(m.get(one.name) ?? []), one]), new Map())].map(([name, list]) => { const metres = list.reduce((s, one) => s + one.metres, 0), mean = (key) => list.reduce((s, one) => s + one[key] * one.metres, 0) / metres; return { name, metres, was: mean("was"), is: mean("is"), i: list.reduce((a, b) => (b.metres > a.metres ? b : a)).i }; }).sort((a, b) => Math.abs(b.is - b.was) - Math.abs(a.is - a.was));
const streetAt = (i) => { const line = network.line(i); return { street: i, at: line[line.length >> 1] }; };
const KINDS = [["all", "Best"], ["ledge", "Ledges"], ["stairs", "Stairs"], ["hill", "Hills"], ["smooth", "Smooth"], ["park", "Skateparks"], ["bench", "Benches"], ["cover", "Dry"], ["good", "I said good"], ["own", "Mine"]];
const SHOPS = [["all", "All", () => true], ["skate", "Skate and sport", (one) => one.t === "sports" || /skate|board/i.test(one.name ?? "")], ["bike", "Bikes", (one) => one.t === "bicycle"], ["wear", "Clothes and shoes", (one) => one.t === "clothes" || one.t === "shoes"], ["used", "Second hand", (one) => /second_hand|charity|antiques/.test(one.t)], ["art", "Books, music, art", (one) => /books|music|art|craft|photo|games/.test(one.t)], ["food", "Groceries", (one) => /supermarket|convenience|bakery|deli|greengrocer/.test(one.t)]];
const GREEN = [["all", "All"], ["park", "Parks"], ["playground", "Playgrounds"], ["pitch", "Courts and gyms"]];
const shopsNow = () => town.places.filter((one) => one.k === "shop" && SHOPS.find(([id]) => id === S.shop)[2](one)).map((one) => { const now = openNow(one.hours); return [one, (now ? (now.open ? 1 : 0.35) : 0.6) * Math.exp(-far(one.at) / 900) * (S.shop === "skate" && /skate|board/i.test(one.name ?? "") ? 20 : 1)]; }).sort((a, b) => b[1] - a[1]).map(([one]) => one);
const greenNow = () => parks.filter((one) => S.green === "all" || one.k === S.green).sort((a, b) => far(a.at) / (a.n ? 2 : 1) - far(b.at) / (b.n ? 2 : 1));
// Six things you did not ask for, near enough to go to now.
function pick() {
  const draw1 = (list, worth) => { const all = list.map((one) => [one, worth(one)]), sum = all.reduce((s, [, w]) => s + w, 0); let at = Math.random() * sum; for (const [one, w] of all) if ((at -= w) <= 0) return one; return all[0]?.[0]; }, close = (one) => Math.exp(-far(one.at) / 1200), skate = (kinds) => draw1(known.all().filter((one) => kinds.includes(one.kind) && one.p > 0.4 && !known.said.has(one.id)), (one) => one.p ** 2 * close(one));
  const food = town.places.filter((one) => one.k === "eat" && openNow(one.hours)?.open);
  S.picks = [["spot", skate(["ledge", "stairs"])], ["spot", skate(["hill", "smooth"])], ["place", draw1(food.length ? food : town.places.filter((one) => one.k === "eat"), close)], ["green", draw1(parks.filter((one) => one.n || one.k !== "park"), close)], ["place", draw1(town.places.filter((one) => one.k === "shop" && /second_hand|books|music|art|antiques|sports/.test(one.t)), close)], ["thing", draw1(hang.hangouts(), (one) => one.score ** 2 * close(one))]].filter(([, one]) => one);
}
const HANG = [["best", "Best"], ["toilet", "Toilets"], ["water", "Water"], ["table", "Tables"], ["seat", "Benches"], ["hangplace", "Hangouts"], ["dry", "Dry"], ["game", "Table tennis"], ["book", "Free books"], ["inside", "Libraries"], ["repair", "Bike repair"]];
function hangNow() {
  if (S.hang === "dry") return known.all().filter((one) => one.kind === "cover").sort((a, b) => far(a.at) - far(b.at));
  if (S.hang === "best") return hang.hangouts().filter((one) => !lore.isGone(one.o)).map((one) => [one, one.score ** 2 * Math.exp(-far(one.at) / 1200) * (rainy() ? (one.has.dry?.far < 40 ? 3 : 0.2) : 1)]).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([one]) => one);
  return hang.list(S.hang).sort((a, b) => far(a.at) * (hang.free(a) ? 1 : 2.5) - far(b.at) * (hang.free(b) ? 1 : 2.5));
}
const any = ([kind, one]) => (kind === "spot" ? spotItem(one) : kind === "green" ? greenItem(one) : kind === "thing" ? thingItem(one) : placeItem(one));
const more = (list, item) => [h("div", { class: "list" }, list.slice(0, S.many).map((one) => item(one))), list.length > S.many ? h("button", { onclick: () => { S.many += 20; draw(); } }, "Show more (" + (list.length - S.many) + ")") : list.length ? null : text("Nothing here yet.")];
const choose = (key) => (id) => { S[key] = id; S.many = 14; dots(true); draw(true); };
const FOCUS = {
  skate: { label: "Skate", icon: "M3 9q1 3 4 3h10q3 0 4-3M8 16.5a1.6 1.6 0 1 0 .01 0M16 16.5a1.6 1.6 0 1 0 .01 0", panel: () => [chips(KINDS, S.kind, choose("kind")), listTools(), S.told ? text(esc(S.told)) : null, more(spotsNow(), spotItem)], page: () => [chips(KINDS, S.kind, choose("kind")), listTools(), S.told ? text(esc(S.told)) : null, h("div", { class: "wall" }, spotsNow().slice(0, 60).map((one) => spotItem(one)))] },
  eat: { label: "Eat", icon: "M7 3v7a3 3 0 0 0 3 3V3M10 13v8M17 21v-8c-2 0-3-2-3-5s1-5 3-5z", panel: () => [chips(TASTES.map(([label], n) => [n, label]), S.taste, choose("taste")), more(eatNow(), placeItem1)], page: () => [chips(TASTES.map(([label], n) => [n, label]), S.taste, choose("taste")), h("h2", {}, "Skate first, then eat"), h("div", { class: "half" }, pairs())] },
  shop: { label: "Shop", icon: "M5 8h14l1 12H4zM9 8V6a3 3 0 0 1 6 0v2", panel: () => [chips(SHOPS, S.shop, choose("shop")), more(shopsNow(), placeItem1)], page: () => [chips(SHOPS, S.shop, choose("shop")), h("div", { class: "wall flat" }, shopsNow().slice(0, 60).map(placeItem1))] },
  parks: { label: "Parks", icon: "M12 21v-6M12 15c-9 0-7-7-4-7c0-6 8-6 8 0c3 0 5 7-4 7", panel: () => [chips(GREEN, S.green, choose("green")), more(greenNow(), greenItem)], page: () => [chips(GREEN, S.green, choose("green")), h("div", { class: "wall flat" }, greenNow().slice(0, 60).map(greenItem))] },
  hang: { label: "Hang out", icon: "M4 12l8-6l8 6M7 11v8h10v-8M10 19v-4h4v4", panel: () => [chips(HANG, S.hang, choose("hang")), S.hang === "best" ? h("small", {}, "Seats, a roof, a toilet, water and food close together.") : null, S.hang === "dry" ? more(hangNow(), spotItem) : more(hangNow(), thingItem), h("button", { onclick: () => startAdding() }, "Add one that is missing")], page: () => [chips(HANG, S.hang, choose("hang")), h("div", { class: "wall flat" }, hangNow().slice(0, 60).map((one) => (S.hang === "dry" ? spotItem(one) : thingItem(one))))] },
  new: { label: "Explore", icon: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z", panel: () => { if (!S.picks) pick(); return [text("Six things around you that you did not ask for."), h("div", { class: "list" }, S.picks.map(any)), h("button", { class: "main", onclick: () => { pick(); dots(true); draw(true); } }, "Show me others")]; }, page: () => { if (!S.picks) pick(); return [h("div", { class: "wall" }, S.picks.map(any)), h("button", { class: "main", onclick: () => { pick(); dots(true); draw(true); } }, "Show me others")]; } },
};
const placeItem1 = (one) => placeItem(one);
const pairs = () => known.all().filter((one) => one.p > 0.55 && one.kind !== "bench").sort((a, b) => worth(b) - worth(a)).map((spot) => [spot, eatNow().filter((one) => metresBetween(one.at, spot.at) < 200)[0]]).filter(([, food], n, list) => food && list.findIndex(([, other]) => other === food) === n).slice(0, 9).map(([spot, food]) => h("div", { class: "box" }, spotItem(spot), placeItem(food, spot.at)));
const focusRow = () => h("div", { class: "focus" }, Object.entries(FOCUS).map(([id, { label, icon }]) => h("button", { "aria-pressed": !(S.home && !S.page) && id === S.focus, onclick: () => setFocus(id), html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icon + '"/></svg>' + label })));
const homePanel = () => [h("h1", {}, "What are you up for?"), sky(), focusRow(), h("div", { class: "row grow" }, h("button", { class: "main", onclick: startRoll }, "Just ride"), h("button", { onclick: () => setMine("garage") }, me.gear().name), h("button", { class: "flag", "aria-label": "Flag something where I am", title: "Flag something where I am", onclick: flagHere, html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + SIGNS.flag[1] + '"/></svg>' }))];
function setFocus(id, kind) { S.home = false; if (id === "new" && S.focus !== "new") S.picks = null; S.focus = id; if (kind) S.kind = kind; S.many = 14; if (id === "new" && !S.picks) pick(); setTab("find"); dots(true); }
const eatNow = () => town.places.filter((one) => one.k === "eat" && TASTES[S.taste][1](one)).map((one) => { const now = openNow(one.hours); return [one, (now ? (now.open ? 1 : 0.1) : 0.45) * Math.exp(-far(one.at) / 700)]; }).sort((a, b) => b[1] - a[1]).map(([one]) => one);
const nextCheck = () => known.toCheck(you.point, S.skipped)[0];
const why = (spot) => "The map thinks: <b>" + known.verdict(spot).toLowerCase() + "</b>. Is it right?";

const SECTIONS = {
  find: { label: "Find", icon: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16.5 16.5L21 21", panel: () => S.home ? homePanel() : [focusRow(), ...FOCUS[S.focus].panel()], page: () => [focusRow(), ...FOCUS[S.focus].page()] },
  go: { label: "Go", icon: "M6 20a2 2 0 1 0 0-4a2 2 0 0 0 0 4M18 8a2 2 0 1 0 0-4a2 2 0 0 0 0 4M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7", panel: () => [h("h1", {}, goal ? "To " + goalName : "Go somewhere"), Object.assign(chips(me.profiles.map((one) => [one.id, one.name]), me.active().id, setProfile), { className: "chips ways-row" }),
      !goal ? text("Search for a place above, click anything on the map, or pick one of these. Drag “You” to where you are.") : route.none ? text(esc(route.none)) : [facts(route, route.line), dryWay(), h("div", { class: "row grow" }, h("button", { class: "main", onclick: startRoll }, "Roll"), h("button", { onclick: () => play(!S.playing) }, S.playing ? "Pause" : "Look ahead")), onTheWay(),
        routeStrip(), h("p", { id: "now" }, why2(route) || "From the side. Yellow is ground you felt yourself."),
        h("div", { class: "row grow" }, h("button", { onclick: keepWay }, "Keep"), h("button", { onclick: showSearch }, "How it’s found"), h("button", { onclick: () => { goal = route = null; hideWay(); board.remove(); draw(true); } }, "Clear"))],
      goal ? null : h("button", { class: "main", onclick: startRoll }, "Just ride"), tuning(), goal ? null : [keptWays(), h("div", { class: "list" }, spotsNow().slice(0, 4).map(spotItem))]],
    page: () => [h("h1", {}, goal ? "Everybody’s way to " + goalName : "Where to?"), goal && !route.none ? h("div", { class: "ways" }, me.profiles.map((one) => { const made = plan(you, goal, one); if (!made.yours) return null; const track = trackOf(made.yours), canvas = h("canvas", { class: "side" }), off = difference(route.line, made.yours); requestAnimationFrame(() => drawSide(canvas, track)); return h("button", { class: "way", "aria-pressed": one === me.active(), onclick: () => { setProfile(one.id); setPage(false); } }, h("div", {}, h("h2", {}, one.name), h("small", {}, one === me.active() ? "Your way now" : off < 0.02 ? "The same streets" : Math.round(off * 100) + "% other streets")), canvas, facts(track, made.yours)); })) : text("Choose where to go first: search above, or open a spot and press “Go here”."),
      goal && !route.none ? [h("h1", {}, "What changes your way?"), text("From least to most of each wish, with the rest of <b>" + esc(me.active().name) + "</b> as it is. Every block is a route: grey is the way you have now, bright is completely other streets. Click one to take it."), h("div", { class: "half wide" }, h("div", { class: "box" }, bands()), tripsBox())] : h("div", { class: "wall" }, spotsNow().slice(0, 8).map((one) => spotItem(one)))] },
  you: { label: "You", icon: "M3 9h18M5 9l-2-2M19 9l2-2M8 13a2 2 0 1 0 0 4a2 2 0 0 0 0-4M16 13a2 2 0 1 0 0 4a2 2 0 0 0 0-4", panel: () => [mineChips(), ...MINE[S.mine].panel()],
    page: () => [mineChips(), ...MINE[S.mine].page()] },
  teach: { label: "Teach", icon: "M12 4l9 4l-9 4l-9-4zM7 10v5c2 2 8 2 10 0v-5", panel: () => { const spot = nextCheck(); return [h("h1", {}, "Teach the map"), text("Spots you checked: <b>" + known.said.size + "</b>. Every answer changes the guess for others of its kind."), spot ? [h("h2", {}, spot.name), h("div", { class: "big" }, picture(spot)), text(esc(about(spot)) + ". " + why(spot)), answers(spot, nextOne), h("button", { onclick: () => { S.skipped.add(spot.id); nextOne(); } }, "I don’t know it")] : text("You have seen them all."), looksFor()]; },
    page: () => { const spot = nextCheck(), photo = spot && photoAt(spot.at); return [h("h1", {}, "Can you skate this?"), spot ? h("div", { class: "deck" }, h("div", { class: "photos" }, h("div", { class: "big" }, picture(spot)), photo ? h("div", { class: "big street" }, photo.element) : null, photo ? h("small", {}, photo.says) : null), h("div", { class: "talk" }, h("h1", {}, spot.name), text(esc(about(spot)) + "."), text(why(spot)), answers(spot, nextOne), h("div", { class: "row grow" }, h("button", { onclick: () => { S.skipped.add(spot.id); nextOne(); } }, "I don’t know it"), h("button", { onclick: () => open({ spot }) }, "See it on the map")), h("small", {}, "Keys: G is good, N is nothing there, space is the next one."))) : text("You have seen them all."),
      h("div", { class: "half" }, h("div", { class: "box" }, looksFor()), h("div", { class: "box" }, h("h2", {}, "What it thinks now"), h("div", { class: "facts" }, [["Looks good", (p) => p > 0.7], ["Maybe", (p) => p > 0.45 && p <= 0.7], ["Doubtful", (p) => p <= 0.45]].map(([label, test]) => h("div", {}, h("strong", {}, known.all().filter((one) => one.x && test(one.p)).length), label.toLowerCase()))), text("You have checked <b>" + known.said.size + "</b>. These numbers move with every answer.")))]; } },
};
const mineChips = () => chips([["garage", "Garage"], ["ways", "Profiles"], ["rides", "Rides"], ["reports", "Reports"], ["data", "Data"]], S.mine, setMine);
const noRides = () => [h("h1", {}, "What your rides change"), text("Every ride you record teaches the map how rough your streets really are. You have none here yet."), h("button", { class: "main", onclick: startRoll }, "Just ride"), h("small", {}, "Did you ride with another browser? Save a copy there, and open it under Your data.")];
const yours = () => dataPanel({ mode: me.mode(), again: () => { dots(); draw(); }, show: showRide, theirs: (list) => { closeSheet(); drawRides(list); } });
function setMine(id) { S.mine = id; setTab("you"); }
const changed = () => { me.saveGear(); dress(); regear(); };
function regear() { dress(); you = planner.snap(you.point, me.mode()) ?? you; mePin.setLngLat(you.point); if (goal) { goal = planner.snap(goal.point, me.mode()) ?? goal; if (S.tab === "go") findWay(); } }
const rack = () => h("div", { class: "rack" }, me.gears.map((one) => h("button", { "aria-pressed": one === me.gear(), onclick: () => { me.ride(one); S.adds = false; regear(); draw(); } }, thumb(one, me.kilometres(one)), h("b", {}, one.name))), h("button", { class: "add", onclick: () => { S.adds = true; draw(); } }, h("i", {}, "+"), h("b", {}, "Add")));
const inch = (v) => String(+v.toFixed(3)) + "”";
const bench = () => {
  if (S.adds) return [h("h2", {}, "What’s new?"), h("div", { class: "kinds" }, Object.entries(me.GEAR_KINDS).map(([kind, { mode, label, ...specs }]) => h("button", { onclick: () => { me.addGear(kind); S.adds = false; S.bench = "looks"; regear(); draw(); } }, sideView({ kind, ...specs }), label)))];
  const one = me.gear(), km = me.kilometres(one), wood = isBoard(one), big = h("div", { class: "big-board" + (wood ? "" : " wide") }), rolling = h("div"), says = h("div", { class: "fits" });
  const feel = () => { const [label, rough, word] = me.feelings(one).find(([name]) => name === S.floor); return { label, rough, word }; };
  const roll = () => { const { label, rough, word } = feel(); rolling.replaceChildren(rollStage(one, label, one.kind === "shoes" ? 1 : rough, calm), h("small", {}, one.kind === "shoes" ? "You walk over anything." : word[0].toUpperCase() + word.slice(1) + " on " + label.toLowerCase() + ".")); };
  const live = () => { big.replaceChildren(wood ? deckView(one, km) : rollStage(one, S.floor, one.kind === "shoes" ? 1 : feel().rough, calm)); if (wood) grab(big.firstChild, one); says.replaceChildren(...fits(one).map(([good, what]) => h("p", { class: good ? "yes" : "no" }, what))); for (const old of document.querySelectorAll('.rack [aria-pressed="true"] svg')) old.replaceWith(thumb(one, km)); if (wood) roll(); };
  const set = (key, v) => { one[key] = v; changed(); draw(); };
  const dial = (key, label, low, high, step, word) => { const now = one[key] ?? spec(one, key), out = h("output", {}, word(now)); return h("label", { class: "wish" }, label, out, h("input", { type: "range", min: low, max: high, step, value: now, oninput: (event) => { one[key] = +event.target.value; out.textContent = word(one[key]); live(); }, onchange: changed })); };
  const tick = (key, label) => h("label", { class: "check" }, Object.assign(h("input", { type: "checkbox", onchange: (event) => { one[key] = event.target.checked; live(); changed(); } }), { checked: !!spec(one, key) }), label);
  const pickOf = (label, key, list, now) => h("div", { class: "pick" }, h("span", {}, label), chips(list, now, (v) => set(key, v)));
  const paint = (label, key, colours, now) => h("div", { class: "pick" }, h("span", {}, label), h("div", { class: "row" }, Object.entries(colours).map(([id, c]) => h("button", { class: "dot", style: "background:" + (c.main ?? c), title: c.label ?? id, "aria-label": label + " " + (c.label ?? id), "aria-pressed": id === now, onclick: () => set(key, id) }))));
  const wheels = [dial("wheel", "Wheels", 45, 125, 1, (v) => v + " mm"), dial("hardness", "Hardness", 60, 104, 1, (v) => (v < 82 ? "soft, " : v < 94 ? "medium, " : "hard, ") + v + "A")];
  const parts = {
    setup: () => [wood ? [dial("width", "Deck width", 6, 11, 0.125, inch), dial("axle", "Truck width (axle)", 5, 11, 0.125, inch), pickOf("Truck height", "stand", [["low", "Low"], ["mid", "Mid"], ["high", "High"]], spec(one, "stand")), pickOf("Riser pads", "riser", RISERS, spec(one, "riser")), wheels, says, one.width === undefined ? h("small", {}, "Deck, trucks and risers are a guess until you set them.") : null]
      : one.kind === "inline" ? [pickOf("Wheels on each skate", "count", [[3, "3"], [4, "4"], [5, "5"]], spec(one, "count")), wheels] : one.kind === "bike" ? [dial("tyre", "Tyres", 18, 130, 1, (v) => v + " mm wide"), tick("air", "Tyres with air"), tick("suspension", "Suspension"), tick("crate", "Crate on the front")] : text("Shoes are shoes. Give them a colour under Looks."),
      one.kind === "shoes" ? null : h("small", {}, "Wheels" + (one.kind === "bike" ? " and suspension" : "") + " change your routes. " + (wood ? "The rest is for you, and the fit is a rule of thumb." : ""))],
    looks: () => [paint(wood ? "Deck" : "Colour", "colour", COLOURS, lookOf(one).colour), wood || one.kind === "inline" ? [paint("Wheels", "wheels", RUBBER, wheelsNow(one)), paint(wood ? "Trucks" : "Frame", "metal", METALS, metalNow(one))] : null,
      wood ? [pickOf("Graphic", "graphic", Object.entries(ART).map(([id, { label }]) => [id, label]), lookOf(one).graphic), h("div", { class: "pick" }, h("span", {}, "Stickers"), h("div", { class: "row" }, Object.keys(STICKERS).map((s) => h("button", { class: "stick", title: STICKERS[s][0], "aria-label": "Stick on " + STICKERS[s][0], onclick: () => { const all = (one.stickers ??= []); if (all.length >= 16) all.shift(); all.push({ s, x: 40 + Math.round(Math.random() * 40), y: 90 + Math.round(Math.random() * 76), r: Math.round(Math.random() * 50 - 25) }); changed(); draw(); } }, stickerSign(s))))), (one.stickers ?? []).length ? h("div", { class: "row grow" }, h("small", {}, "Drag them on the board. Double-click peels one off."), h("button", { onclick: () => { one.stickers.pop(); changed(); draw(); } }, "Peel off last")) : null,
        h("label", { class: "pick" }, h("span", {}, "Write on it"), h("input", { value: one.tag ?? "", maxlength: 14, placeholder: "Your name, your crew", oninput: (event) => { one.tag = event.target.value; live(); }, onchange: changed }))] : null,
      h("div", { class: "row grow" }, h("button", { onclick: shuffle }, "Surprise me"), h("button", { onclick: async (event) => { const a = h("a", { href: URL.createObjectURL(await photograph(one, km)), download: one.name + ".png" }); a.click(); event.target.textContent = "Saved"; } }, "Save a picture"))],
    story: () => { const { rides: many, most, rough } = me.storyOf(one); return [h("div", { class: "facts" }, h("div", {}, h("strong", {}, km.toFixed(1) + " km"), "together"), h("div", {}, h("strong", {}, many), many === 1 ? "ride" : "rides")), most ? text("You ride it most on <b>" + esc(most) + "</b>.") : text("No rides recorded with it yet."), rough ? text("The roughest it felt was <b>" + esc(rough) + "</b>.") : null, wood ? h("small", {}, "Every 3 km adds a scratch to the drawing.") : null, h("label", { class: "pick" }, h("span", {}, "Notes"), h("textarea", { maxlength: 600, placeholder: "Brand, bearings, bushings, when you got it, what broke…", onchange: (event) => { one.note = event.target.value; me.saveGear(); } }, one.note ?? ""))]; },
  };
  const shuffle = () => { const from = (o) => { const all = Object.keys(o); return all[Math.floor(Math.random() * all.length)]; }; one.colour = from(COLOURS); if (wood || one.kind === "inline") { one.wheels = from(RUBBER); one.metal = from(METALS); } if (wood) { one.graphic = from(ART); one.stickers = Array.from({ length: 1 + Math.floor(Math.random() * 4) }, () => ({ s: from(STICKERS), x: 38 + Math.round(Math.random() * 44), y: 84 + Math.round(Math.random() * 88), r: Math.round(Math.random() * 60 - 30) })); } changed(); draw(); };
  live();
  return [h("input", { class: "name", value: one.name, maxlength: 24, "aria-label": "Name", onchange: (event) => { one.name = event.target.value.trim() || one.name; changed(); draw(); } }), h("div", { class: "stage" }, big, wood ? h("div", { class: "beside" }, rolling, h("div", { class: "chips" }, me.feelings(one).map(([name]) => h("button", { "aria-pressed": name === S.floor, onclick: () => { S.floor = name; draw(); } }, name)))) : one.kind === "shoes" ? null : h("div", { class: "chips" }, me.feelings(one).map(([name]) => h("button", { "aria-pressed": name === S.floor, onclick: () => { S.floor = name; draw(); } }, name)))),
    chips([["setup", "Setup"], ["looks", "Looks"], ["story", "Story"]], S.bench, (id) => { S.bench = id; draw(); }), ...parts[S.bench](), me.gears.length > 1 ? h("button", { class: "back", onclick: () => { me.removeGear(one); regear(); draw(); } }, "Take it off the wall") : null];
};
// Stickers move with your finger.
function grab(board, one) {
  let held = null; const at = (event) => new DOMPoint(event.clientX, event.clientY).matrixTransform(board.getScreenCTM().inverse());
  board.onpointerdown = (event) => { const el = event.target.closest(".sticker"); if (!el) return; const p = at(event), s = one.stickers[+el.dataset.n]; held = { el, s, x: s.x - p.x, y: s.y - p.y }; board.setPointerCapture(event.pointerId); event.preventDefault(); };
  board.onpointermove = (event) => { if (!held) return; const p = at(event), { el, s } = held; s.x = Math.round(Math.max(20, Math.min(100, p.x + held.x))); s.y = Math.round(Math.max(6, Math.min(250, p.y + held.y))); el.setAttribute("transform", "translate(" + s.x + " " + s.y + ") rotate(" + s.r + ")"); };
  board.onpointerup = () => { if (held) { held = null; changed(); } };
  board.ondblclick = (event) => { const el = event.target.closest(".sticker"); if (el) { one.stickers.splice(+el.dataset.n, 1); changed(); draw(); } };
}
const likeChips = (one) => h("div", { class: "chips" }, Object.entries(me.LIKES).map(([kind, label]) => h("button", { "aria-pressed": one.likes.includes(kind), onclick: () => { one.likes = one.likes.includes(kind) ? one.likes.filter((k) => k !== kind) : [...one.likes, kind]; me.saveProfiles(); dots(); draw(); } }, label)));
const editor = () => { const one = me.active(); return [h("input", { class: "name", value: one.name, maxlength: 30, "aria-label": "Name", onchange: (event) => { one.name = event.target.value.trim() || one.name; me.saveProfiles(); draw(); } }), one.from ? h("small", {}, "From " + one.from) : null, h("h2", {}, "What are you into?"), likeChips(one), h("small", {}, one.likes.length ? "These come first in Spots and make your habitats." : "Nothing chosen: everything counts."), h("h2", {}, "How do you like to move?"), wishes(),
  h("div", { class: "row grow" }, h("button", { class: "main", onclick: (event) => copy(event.target, me.linkTo(one)) }, "Copy link"), h("button", { onclick: () => { me.addProfile({ ...one, name: one.name + " 2", from: null }); draw(true); } }, "Make a copy"), me.isBuilt(one) ? h("button", { onclick: () => { me.putBack(one); dots(); draw(); } }, "Put back") : h("button", { onclick: () => { me.removeProfile(one); dots(); draw(true); } }, "Delete"))]; };
const offer = () => S.offer ? h("div", { class: "box offer" }, h("h2", {}, "Try " + S.offer.name + "?"), text("Somebody shared how they like to move through the city."), h("div", { class: "row grow" }, h("button", { class: "main", onclick: () => { me.addProfile(S.offer); S.offer = null; dots(); draw(true); } }, "Try it"), h("button", { onclick: () => { S.offer = null; draw(); } }, "No thanks"))) : null;
const MINE = {
  garage: { panel: () => [h("h1", {}, "Your garage"), rack(), bench()], page: () => [h("h1", {}, "Your garage"), h("div", { class: "half" }, h("div", { class: "box" }, rack()), h("div", { class: "box" }, bench()))] },
  ways: { panel: () => [h("h1", {}, "Your ways"), offer(), chips(me.profiles.map((one) => [one.id, one.name]), me.active().id, setProfile), editor()], page: () => [h("h1", {}, "Your ways"), offer(), h("div", { class: "half" }, h("div", { class: "list" }, me.profiles.map((one) => h("button", { class: "item card", "aria-pressed": one === me.active(), onclick: () => setProfile(one.id) }, h("span", {}, h("strong", {}, one.name), one.likes.length ? one.likes.map((k) => me.LIKES[k]).join(", ") : "Everything", h("span", { class: "print", html: Object.keys(me.WISHES).map((key) => { const [, low, high] = me.WISHES[key]; return '<i style="height:' + (4 + (one.wish[key] - low) / (high - low) * 30).toFixed(0) + 'px"></i>'; }).join("") }))))), h("div", { class: "box" }, editor()))] },
  reports: { panel: reportPanel, page: () => [h("div", { class: "one" }, reportPanel().flat(3).filter(Boolean))] },
  data: { panel: yours, page: () => [h("div", { class: "one" }, yours().flat(3).filter(Boolean))] },
  rides: { panel: () => !rides.length ? noRides() : [h("h1", {}, "What your rides changed"), dragStrip(drawShakes), h("p", { id: "now" }, "How much your phone shook."), h("button", { class: "main", onclick: () => play(!S.playing) }, S.playing ? "Pause" : "Play my rides"), h("h2", {}, "Where we were most wrong"),
      h("div", { class: "list" }, byName().slice(0, 12).map((one) => h("button", { class: "item", style: "grid-template-columns:1fr", onclick: () => open(streetAt(one.i)) }, h("span", {}, h("strong", {}, one.name), h("span", { html: one.was.toFixed(1) + " → <b>" + one.is.toFixed(1) + "</b>, " + (one.is > one.was ? "rougher" : "smoother") + " than we thought" })))))],
    page: () => !rides.length ? noRides() : [h("h1", {}, "Your rides against our guess"), h("div", { class: "facts" }, h("div", {}, h("strong", {}, rides.length), "rides"), h("div", {}, h("strong", {}, distance([...felt.keys()].reduce((s, i) => s + network.length[i], 0))), "of street felt"), h("div", {}, h("strong", {}, felt.size), "street pieces")), text("Grey is what we thought, yellow is what you felt. Left is smooth, right is rough."),
      h("div", { class: "shift" }, byName().slice(0, 24).map((one) => [h("button", { style: "text-align:left;background:none;padding:0;min-height:30px", onclick: () => open(streetAt(one.i)) }, one.name), h("div", { html: '<svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5H100" stroke="#3d4553" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="M' + one.was * 10 + " 5H" + one.is * 10 + '" stroke="#ffc52e" stroke-width="4" vector-effect="non-scaling-stroke"/><path d="M' + one.was * 10 + ' 5h.01" stroke="#aeb6c4" stroke-width="13" stroke-linecap="round" vector-effect="non-scaling-stroke"/><path d="M' + one.is * 10 + ' 5h.01" stroke="#ffc52e" stroke-width="17" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>' }), h("small", {}, one.was.toFixed(1) + " → " + one.is.toFixed(1))]))] }
};
const looksFor = () => { const kind = nextCheck()?.kind ?? "ledge", weights = known.weightsFor(kind), most = Math.max(...Object.keys(known.LOOKS).map((key) => Math.max(weights[key], known.startWeights[key]))); return [h("h2", {}, "What it looks for in " + ({ hill: "hills", smooth: "streets", cover: "dry places", stairs: "stairs" }[kind] ?? "ledges")), h("div", { class: "bars" }, Object.entries(known.LOOKS).map(([key, label]) => { const off = weights[key] - known.startWeights[key]; return [h("span", {}, label + (off > 0.05 ? " ↑" : off < -0.05 ? " ↓" : "")), h("i", { style: "--v:" + Math.max(2, Math.round((weights[key] / most) * 100)) + "%" })]; })), h("small", {}, known.said.size ? "Arrows show what your answers changed." : "This is where it starts, before your first answer.")]; };
function nextOne() { const spot = nextCheck(); if (!S.page && spot) { ring.setLngLat(spot.at).addTo(map); drawn("spot", spot.lines.map((l) => lineOf(l))); lookAt([spot.at, ...spot.lines.flat()], 17.6); } draw(true); }
function setProfile(id) { me.choose(me.profiles.find((one) => one.id === id)); S.trips = null; dots(); if (goal && S.tab === "go") findWay(true); draw(); }
const mix = (off) => { const a = [69, 78, 94], b = [255, 110, 214], t = Math.min(1, off * 1.15); return "rgb(" + a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(",") + ")"; };
let asking = 0;
const stopWhat = () => { asking++; S.what = null; };
// After every change: what would the way be with a little more or less of each wish?
function askWhatIf() {
  const mine = ++asking; if (S.what) S.what.old = true;
  setTimeout(async () => {
    if (mine !== asking || !(S.tune || S.page) || !goal || route?.none) return;
    const rows = new Map(), line = route.line; S.what = { rows };
    await whatIf(you, goal, me.active(), line, (key, row) => { if (mine !== asking) return; rows.set(key, row); paintBands(); }, () => mine !== asking);
    if (mine !== asking) return;
    const seen = new Map(); for (const row of rows.values()) for (const one of row) if (one.yours && one.off > 0.05) seen.set(one.yours.steps.map((s) => s.street).join(), one);
    drawn("others", [...seen.values()].sort((a, b) => a.off - b.off).map((one) => lineOf(one.yours.line, { colour: mix(Math.max(0.35, one.off)) }))); S.what.ways = seen.size + 1; paintBands();
  }, 250);
}
const effect = (row) => { const most = Math.max(...row.map((one) => one.off ?? 0)); let jump = 0, at = 0; for (let k = 1; k < row.length; k++) if (row[k].yours && row[k - 1].yours) { const off = difference(row[k - 1].yours, row[k].yours); if (off > jump) { jump = off; at = k; } } return { most, jump, at }; };
function paintBands() {
  for (const band of document.querySelectorAll(".band")) { const row = S.what?.rows.get(band.dataset.key); if (!row) continue;
    band.classList.remove("wait"); [...band.children].forEach((cell, k) => { cell.style.background = row[k].off === null ? "#171a21" : mix(row[k].off); cell.title = row[k].off === null ? "No way" : row[k].off < 0.02 ? "The way you have" : Math.round(row[k].off * 100) + "% other streets"; cell.classList.toggle("edge", k > 0 && !!row[k].yours && !!row[k - 1].yours && difference(row[k - 1].yours, row[k].yours) > 0.02); }); }
  for (const say of document.querySelectorAll("[data-effect]")) { const row = S.what?.rows.get(say.dataset.effect); if (row) { const { most, jump } = effect(row); say.textContent = most < 0.03 ? "changes nothing here" : jump > 0.4 ? "one step changes " + Math.round(jump * 100) + "%" : "up to " + Math.round(most * 100) + "% other streets"; } }
  const many = $("many"); if (many) many.textContent = S.what?.ways ? S.what.ways + " different ways found from " + Object.keys(me.WISHES).length * 11 + " tries." : "Trying out every wish…";
}
const band = (key) => { const [, low, high] = me.WISHES[key]; return h("div", { class: "band wait", "data-key": key }, Array.from({ length: 11 }, (_, k) => h("i", { onclick: (event) => { event.preventDefault(); setWish(key, Math.round(low + ((high - low) * k) / 10)); } }))); };
function setWish(key, v) { me.active().wish[key] = v; S.trips = null; me.saveProfiles(); if (goal && S.tab === "go") findWay(); draw(); }
const wishes = () => { const one = me.active(), live = goal && S.tab === "go"; if (live) requestAnimationFrame(paintBands); return Object.entries(me.WISHES).map(([key, [label, low, high, say]]) => { const out = h("output", {}, say(one.wish[key])); return h("label", { class: "wish" }, label, out, h("input", { type: "range", min: low, max: high, value: one.wish[key], "data-wish": key, oninput: (event) => { one.wish[key] = +event.target.value; out.textContent = say(one.wish[key]); if (live) findWay(); }, onchange: () => { setWish(key, one.wish[key]); document.querySelector('[data-wish="' + key + '"]')?.focus(); } }), live ? band(key) : null); }); };
const bands = () => { requestAnimationFrame(paintBands); return [h("h2", {}, "This trip"), Object.entries(me.WISHES).map(([key, [label]]) => h("div", { class: "wish" }, h("span", {}, label), h("small", { "data-effect": key }, "…"), band(key))), h("small", { id: "many" }, "")]; };
const names = (key) => key === "wheels" ? "Small hard or big soft wheels" : me.WISHES[key][0];
const tripsBox = () => h("div", { class: "box", id: "trips" }, h("h2", {}, "Is it always like that?"), S.trips ? [text(S.trips.done < S.trips.all ? "Trip " + S.trips.done + " of " + S.trips.all + "…" : "Over " + S.trips.all + " trips from you to spots around the city. How much of the way changes between none and all of one wish:"), h("div", { class: "bars" }, S.trips.rows.map((one) => [h("span", {}, names(one.key)), h("i", { style: "--v:" + Math.round(one.off * 100) + "%", title: one.changed + " of " + one.trips + " trips change" }), h("small", {}, Math.round(one.off * 100) + "%")]))] : [text("One trip can be a coincidence. This tries every wish on 12 other trips."), h("button", { class: "main", onclick: tryTrips }, "Try 12 trips")]);
async function tryTrips() {
  const goals = []; for (const spot of known.all().filter((one) => one.p > 0.5 && far(one.at) > 700 && far(one.at) < 3500).sort((a, b) => b.p - a.p)) { if (goals.length === 12) break; if (goals.some((other) => metresBetween(other.point, spot.at) < 700)) continue; const at = planner.snap(spot.at, me.mode()); if (at) goals.push(at); }
  const mine = S.trips = { done: 0, all: goals.length, rows: [] }, show = () => $("trips")?.replaceWith(tripsBox()); show();
  await overTrips(you, goals, me.active(), (done, rows) => { mine.done = done; mine.rows = rows; if (S.trips === mine) show(); }, () => S.trips !== mine);
}
const tuning = () => { const box = h("details", { ontoggle: () => { if (S.tune === box.open) return; S.tune = box.open; if (box.open && goal) askWhatIf(); else if (!box.open) { stopWhat(); drawn("others", []); } } }, h("summary", {}, "Change " + me.active().name), goal ? h("p", {}, h("small", { id: "many" }, "")) : null, goal ? h("small", {}, "The bar under each slider shows where the way changes, and how much.") : null, wishes()); box.open = S.tune; return box; };
function showSearch() { const { best, reached } = flood(you, goal, me.active(), route.strength); streets.setWave(best); streets.setGhost(null); streets.grow = 0; wave = { began: performance.now(), reached }; lookAt(route.line.line, 16); }

// ---------------------------------------------------------------- drawing the screen

function draw(top) {
  if (roll.isRolling()) return;
  if (top && drawer.isLow()) drawer.settle("half");      // something new to read
  strip = null; const part = SECTIONS[S.tab], box = S.page ? $("page") : $("panel"), kept = box.scrollTop;
  for (const b of $("bar").children) b.setAttribute("aria-pressed", b.dataset.tab === S.tab);
  $("page").hidden = !S.page; $("drawer").hidden = S.page; $("as-map").setAttribute("aria-pressed", !S.page); $("as-page").setAttribute("aria-pressed", S.page);
  if (S.page) $("page").replaceChildren(S.item ? h("div", { class: "one" }, h("button", { class: "back", onclick: close }, "← " + part.label), detail(S.item)) : h("div", {}, part.page().flat(3)));
  else $("panel").replaceChildren(...(S.done ? arrived() : S.adding ? addForm() : S.item ? [h("button", { class: "back", onclick: close }, "← " + part.label), ...detail(S.item)] : part.panel()).flat(3).filter(Boolean));
  for (const id of ["panel", "drawer"]) $(id).classList.toggle("small", S.tab === "find" && S.home && !S.done && !S.adding && !S.item);
  drawer.title($("panel").querySelector("h1")?.textContent ?? FOCUS[S.focus].label);
  if (!S.page && bottomPanel()) for (const row of $("panel").querySelectorAll(".focus + .chips, .ways-row, #panel > .chips:first-child")) { const on = row.querySelector("[aria-pressed=true]"); if (on) row.scrollLeft = on.getBoundingClientRect().left - row.getBoundingClientRect().left - 60; }
  box.scrollTop = top ? 0 : kept;
}
function setPage(on, quiet) { S.page = on; if (on && S.tab === "go" && goal && !S.what) askWhatIf(); S.playing = false; if (!quiet) draw(true); }
function setTab(tab) {
  drawer.settle("half");
  if (S.playing) S.playing = false; S.tab = tab; S.item = null; S.done = null; S.adding = null; S.roll = null; S.head = 0; S.told = ""; ring.remove(); addPin.remove(); board.remove(); drawn("spot", []); streets.ride = shows.rides ? 1e8 : -1;
  dots(); if (tab === "go" && goal) findWay(true); else hideWay();
  if (ridesOpen() && !S.page && beats.length) lookAt(beats.map((beat) => beat.at), 16);
  if (tab === "teach") { nextOne(); return; } draw(true);
}
const lit = (one) => known.isNeed(one) ? false : S.tab !== "find" ? true : S.focus === "hang" ? S.hang === "dry" && one.kind === "cover" : S.focus === "skate" ? S.kind === "all" || (S.kind === "good" ? known.said.get(one.id)?.value === "good" || one.kind === "own" : one.kind === S.kind) : S.focus === "new" ? !!S.picks?.some(([, other]) => other === one) : false;
// What you look for is bright. Other skate spots are dim, and gone when you look for something else.
let signed = [];
function dots(move) {
  const find = S.tab === "find", skate = !find || S.focus === "skate", picked = find && (S.focus === "new" || (S.focus === "hang" && S.hang === "dry") || (S.focus === "skate" && S.kind !== "all")), list = known.all();
  drawn("spots", list.map((one, n) => { const on = lit(one); return point(one.at, { n, on: on ? 1 : 0, p: picked && on ? Math.max(0.6, one.p) : one.p, kind: one.kind, w: one.p * one.p * (me.likes(one.kind) ? (one.kind === "smooth" ? 0.35 : 1) : 0) }); }).filter(({ properties: q }) => (q.on ? picked || q.p > 0.45 : skate && q.p > 0.45)));
  const bright = picked ? list.filter(lit) : [], places = find ? (S.focus === "eat" ? eatNow() : S.focus === "shop" ? shopsNow() : S.focus === "new" ? (S.picks ?? []).filter(([kind]) => kind === "place").map(([, one]) => one) : []) : [], green = find ? (S.focus === "parks" ? greenNow() : S.focus === "new" ? (S.picks ?? []).filter(([kind]) => kind === "green").map(([, one]) => one) : []) : [];
  signed = [];
  const sign = (one, hit) => { signed.push(one); return point(one.at, { n: signed.length - 1, sign: one.k, ...(hit === undefined ? {} : { hit }) }); }, hanging = find && S.focus === "hang", hung = hanging && S.hang !== "dry" ? hangNow() : find && S.focus === "new" ? (S.picks ?? []).filter(([kind]) => kind === "thing").map(([, one]) => one) : [];
  drawn("signs", [...(hanging && S.hang !== "best" ? [] : [...hang.list("toilet"), ...hang.list("water")].map((one) => sign(one))), ...hung.map((one, n) => sign(one, -n))]);
  drawn("marks", [...bright.flatMap((one) => one.lines.filter((l) => l.length > 1).map((l) => lineOf(l, { kind: one.kind }))), ...green.map((one) => ({ type: "Feature", properties: {}, geometry: one.g }))]);
  drawn("hits", [...places.map((one) => point(one.at, { t: town.places.indexOf(one), name: one.name ?? kindOf(one), colour: one.k === "eat" ? "#ffb08a" : "#c3cbe6" })), ...green.map((one) => point(one.at, { g: parks.indexOf(one), name: one.n ?? "", colour: "#7fe08a" }))]);
  if (!ridesOpen()) { streets.ride = shows.rides && !picked && !places.length && !green.length && !hung.length ? 1e8 : -1; map.triggerRepaint(); }
  if (!move || S.page) return;
  // Only move the map when hardly any of it is in view.
  const shown = [...bright, ...places, ...green, ...hung].sort((a, b) => far(a.at) - far(b.at)), view = map.getBounds(); if (shown.length && shown.filter((one) => view.contains(one.at)).length < Math.min(3, shown.length)) lookAt([you.point, ...shown.slice(0, 6).map((one) => one.at)], 16.5);
}
$("bar").append(...Object.entries(SECTIONS).map(([id, { label, icon }]) => h("button", { "data-tab": id, onclick: () => { if (id === S.tab && drawer.isLow() && !S.page) return drawer.settle("half"); if (id === "find" && S.tab === "find" && !S.item && !S.adding && !S.done) S.home = !S.home; setTab(id); }, html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icon + '"/></svg>' + label })));
$("me").onclick = findMe; $("as-map").onclick = () => setPage(false); $("as-page").onclick = () => setPage(true);
$("layers").onclick = () => { const on = $("shows").hidden; if (on) drawer.settle("low"); $("shows").hidden = !on; $("layers").setAttribute("aria-expanded", on); };
$("shows").append(...[["needs", "Toilets and water"], ["rain", "Rainy day"], ["habitats", "Habitats"], ["paving", "Paving"], ["spots", "Skate spots"], ["town", "Food and shops"], ["works", "Roadworks and events"], ["reports", "My reports"], ["rides", "Streets I felt"], ...(hasOutside ? [["trees", "Trees"], ["lights", "Street lights"], ["small", "Bins and drains"]] : []), ["slopes", "Slopes and drops"], ["tall", "3D buildings"]].map(([id, label]) => h("label", {}, label, Object.assign(h("input", { type: "checkbox", id: "show-" + id, onchange: (event) => { show(id, event.target.checked); if (["trees", "lights", "small", "tall"].includes(id)) showOutside(id); if (S.page) setPage(false); else if (id === "rain") draw(!bottomPanel()); } }), { checked: shows[id] }))),
  h("div", { class: "key" }, GROUND.map((one) => h("span", {}, h("i", { style: "background-image:url(" + pattern(one).toDataURL() + ")" }), one.label))));

// ---------------------------------------------------------------- search: everything in one box

const things = [...known.all().map((spot) => ({ get name() { return spot.name; }, about: known.TYPES[spot.kind], words: (spot.name + " " + spot.what + " " + known.TYPES[spot.kind]).toLowerCase(), at: spot.at, act: () => open({ spot }), weight: 0.9 * spot.p })),
  ...town.places.map((place) => ({ name: place.name ?? kindOf(place), about: dishes(place) ? kindOf(place) + ", " + dishes(place) : kindOf(place), words: ((place.name ?? "") + " " + kindOf(place) + " " + (place.cuisine ?? "").replace(/[_;]/g, " ")).toLowerCase(), at: place.at, act: () => open({ places: [place] }), weight: 1 }))];
things.push(...hang.things.filter((one) => one.k !== "seat").map((one) => ({ name: thingName(one), about: hang.THINGS[one.k][0], words: (thingName(one) + " " + hang.THINGS[one.k].join(" ")).toLowerCase(), at: one.at, act: () => openThing(one), weight: 0.9 })));
things.push(...parks.filter((one) => one.n).map((one) => ({ name: one.n, about: "Park", words: one.n.toLowerCase() + " park", at: one.at, act: () => open({ green: one, at: one.at }), weight: 1 })));
{ const seen = new Set(); for (let i = 0; i < network.count; i++) { const name = network.name(i); if (name && !seen.has(name)) { seen.add(name); things.push({ name, about: "Street", words: name.toLowerCase(), ...streetAt(i), act: () => open(streetAt(i)), weight: 1.1 }); } } }
const commands = [["Add a spot", "add new spot", () => { setFocus("skate"); startAdding(); }], ["Ledges near you", "ledge ledges wall curb grind", () => { setFocus("skate", "ledge"); }], ["Hills near you", "hill hills slope downhill", () => { setFocus("skate", "hill"); }], ["Smooth streets", "smooth flat street cruise", () => { setFocus("skate", "smooth"); }], ["Stairs near you", "stairs stair steps gap", () => setFocus("skate", "stairs")], ["Benches", "bench benches", () => setFocus("skate", "bench")], ["Toilets near you", "toilet toilets wc", () => { S.hang = "toilet"; setFocus("hang"); }], ["Drinking water near you", "water drink tap fountain", () => { S.hang = "water"; setFocus("hang"); }], ["Hang out", "hang hangout chill sit", () => { S.hang = "best"; setFocus("hang"); }], ["Shops", "shop shops store", () => setFocus("shop")], ["Parks", "parks green playground", () => setFocus("parks")], ["Surprise me", "surprise explore random new", () => setFocus("new")], ["Skateparks", "skatepark park bowl", () => { setFocus("skate", "park"); }], ["Food that is open now", "food eat open hungry", () => setFocus("eat")], ["Play my rides", "rides play my", () => { setPage(false, true); setMine("rides"); play(true); }], ["3D buildings", "3d buildings", () => $("show-tall").click()], ["Slopes on the map", "slopes incline height", () => $("show-slopes").click()], ["My garage", "garage board wheels skates bike gear", () => setMine("garage")], ["Your data", "data backup copy export import file save rides", () => setMine("data")], ["Flag something here", "flag report loose bricks glass hole broken problem", () => flagHere()], ["Your reports", "reports flags", () => setMine("reports")], ["Just ride", "ride roll record start go", () => startRoll()], ["My profiles", "profile profiles way ways style", () => setMine("ways")], ["Dry places", "rain dry covered cover weather roof", () => { if (!shows.rain) $("show-rain").click(); setFocus("skate", "cover"); }], ["Habitats", "habitat habitats", () => $("show-habitats").click()], ["Teach the map", "teach check rate learn", () => setTab("teach")]];
let hits = [], chosen = 0;
function search() {
  const typed = $("ask").value.trim(), q = typed.toLowerCase(), at = known.placeIn(typed); chosen = 0;
  if (!q) hits = [];
  else if (at) hits = [{ name: "Go to this place", about: at[1].toFixed(5) + ", " + at[0].toFixed(5), act: () => open({ at }) }];
  else if (/goo\.gl|maps\.app/.test(q)) hits = [{ name: "This short link hides the place", about: "Open it, then copy the long address or the coordinates", act: () => {} }];
  else hits = [...commands.filter(([name, words]) => (name.toLowerCase() + " " + words).split(" ").some((word) => word.startsWith(q))).slice(0, 2).map(([name, , act]) => ({ name, about: "", act, now: true })),
    ...things.map((one) => { const k = one.words.indexOf(q); return k < 0 ? null : [one, one.weight * (k === 0 ? 3 : one.words[k - 1] === " " ? 2 : 0.6) * (1 / (1 + far(one.at) / 1500))]; }).filter(Boolean).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([one]) => one)];
  $("hits").hidden = !q; $("hits").replaceChildren(...(hits.length ? hits.map((one, n) => h("li", {}, h("button", { class: n === chosen ? "on" : "", onclick: () => take(one) }, one.name, one.about ? h("small", {}, one.about + (one.at ? ", " + distance(far(one.at)) : "")) : null))) : [h("li", { style: "padding:8px 12px" }, "Nothing found. Try a street, a food or a kind of spot.")]));
}
function take(one) { if (!one) return; $("hits").hidden = true; $("ask").value = ""; $("ask").blur(); if (one.now) one.act(); else drawer.afterTyping(one.act); }
$("ask-stop").onclick = () => { $("ask").value = ""; $("ask").blur(); search(); };
$("ask").oninput = search; $("ask").onfocus = search;
$("ask").onkeydown = (event) => { if (event.key === "Enter") take(hits[chosen]); else if (event.key === "Escape") { $("ask").value = ""; search(); } else if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); chosen = (chosen + (event.key === "ArrowDown" ? 1 : -1) + hits.length) % (hits.length || 1); [...$("hits").querySelectorAll("button")].forEach((b, n) => b.classList.toggle("on", n === chosen)); } };
addEventListener("pointerdown", (event) => { if (!$("find").contains(event.target)) $("hits").hidden = true; if (!$("tools").contains(event.target)) { $("shows").hidden = true; $("layers").setAttribute("aria-expanded", false); } });
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && isOpen()) return closeSheet();
  if (roll.isRolling() || isOpen() || /INPUT|TEXTAREA/.test(event.target.tagName) || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "/") { event.preventDefault(); $("ask").focus(); } else if (event.key === "Escape") { if (S.item || S.adding || S.done) close(); else if (S.page) setPage(false); }
  else if (S.tab === "teach" && S.page) { const spot = nextCheck(); if (!spot) return; if (event.key === "g") known.say(spot, "good"); else if (event.key === "n") known.say(spot, "none"); else if (event.key === " " && event.target.tagName !== "BUTTON") { event.preventDefault(); S.skipped.add(spot.id); } else return; dots(); nextOne(); }
});

// ---------------------------------------------------------------- the map: click anything, in every section

const inBuilding = new Map(); for (const one of town.places) if (one.b !== undefined) inBuilding.set(one.b, [...(inBuilding.get(one.b) ?? []), one]);
for (const list of inBuilding.values()) list.sort((a, b) => (a.k === "eat" ? 0 : 1) - (b.k === "eat" ? 0 : 1));
function under(p, exact) {
  const [mark] = map.queryRenderedFeatures([[p.x - 8, p.y - 8], [p.x + 8, p.y + 8]], { layers: ["reports", "works", "works-closed"] });
  if (mark?.layer.id === "reports") { const one = reports.list[mark.properties.n]; if (one) return { report: one, at: one.at }; }
  if (mark?.layer.id === "works") { const one = S.works?.[mark.properties.n]; if (one) return { notice: one, at: one.at }; }
  const at = map.unproject(p).toArray(), [dot] = shows.spots ? map.queryRenderedFeatures([[p.x - 7, p.y - 7], [p.x + 7, p.y + 7]], { layers: ["spots"], filter: ["==", ["get", "on"], 1] }) : []; if (dot) return { spot: known.all()[dot.properties.n] };
  const [sign] = map.queryRenderedFeatures([[p.x - 4, p.y - 4], [p.x + 4, p.y + 4]], { layers: ["sign-hits", "signs"] }); if (sign) { const one = signed[sign.properties.n]; if (one) return one.mine ? { spot: one.mine } : { thing: one, at: one.at }; }
  const [hit] = map.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers: ["hits", "hit-names"] }); if (hit) return hit.properties.t !== undefined ? { places: [town.places[hit.properties.t]] } : { green: parks[hit.properties.g], at: parks[hit.properties.g].at };
  const [one] = shows.town || shows.tall ? map.queryRenderedFeatures(p, { layers: ["places", ...(shows.tall && map.getLayer("tall") ? ["tall"] : []), "shops"].filter((id) => map.getLayer(id)) }) : [];
  if (one?.layer.id === "places") return { places: [town.places[one.properties.n]] }; if (one && inBuilding.has(one.properties.b)) return { places: inBuilding.get(one.properties.b) };
  const near = network.nearest(at, Math.max(8, 30 * 0.6 * 156543 / 2 ** map.getZoom() / 2)); return near ? { street: near.street, at: near.point ?? at } : exact ? { at } : null;
}
// The first tap on the map while you type only puts the keyboard away.
let wasTyping = false; for (const what of ["touchstart", "mousedown"]) map.on(what, () => { if (what === "touchstart" || !wasTyping) wasTyping = drawer.isTyping(); drawer.stopTyping(); });
drawer.watch(map);
map.on("click", ({ point: p }) => { if (roll.isRolling()) return; if (wasTyping) { wasTyping = false; return; } if (S.adding) { S.adding.at = map.unproject(p).toArray(); addPin.setLngLat(S.adding.at); return; } open(under(p, true)); });
map.on("mousemove", ({ point: p }) => { if (roll.isRolling()) return; const one = under(p); streets.hovered = one?.street ?? -1; map.triggerRepaint(); map.getCanvas().style.cursor = one ? "pointer" : ""; const t = $("tip"); t.hidden = !one; if (!one) return;
  t.innerHTML = one.report ? "<b>" + esc(reports.name(one.report)) + "</b><br>" + esc(reports.when(one.report)) : one.notice ? "<b>" + esc(live.title(one.notice)) + "</b><br>" + esc(live.whenSays(one.notice)) : one.spot ? "<b>" + esc(one.spot.name) + "</b><br>" + esc(known.verdict(one.spot)) : one.thing ? "<b>" + esc(thingName(one.thing)) + "</b><br>" + esc(thingAbout(one.thing)) : one.green ? "<b>" + esc(greenName(one.green)) + "</b>" : one.places ? one.places.slice(0, 3).map((x) => "<b>" + esc(x.name ?? kindOf(x)) + "</b>").join("<br>") + (one.places.length > 3 ? "<br>and " + (one.places.length - 3) + " more" : "") : "<b>" + esc(network.name(one.street) ?? "Path") + "</b><br>" + esc(paves(network.fact("paving", one.street))); t.style.transform = "translate(" + Math.min(innerWidth - 230, p.x + 16) + "px," + (p.y + 18) + "px)"; });
map.on("mouseout", () => { $("tip").hidden = true; streets.hovered = -1; });
map.on("dragstart", () => { S.free = true; });

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const gone = Math.min(0.06, (now - last) / 1000); last = now;
  if (S.playing && now - S.began > (calm ? 0 : 700)) {
    const end = ridesOpen() ? whole : route.metres, here = step(Math.min(end, S.head + gone * (ridesOpen() ? 34 : 75))), c = map.getCenter(), ease = 1 - Math.exp(-gone * 4);
    if (!calm && !S.free) map.jumpTo({ center: [c.lng + (here.at[0] - c.lng) * ease, c.lat + (here.at[1] - c.lat) * ease] });
    if (S.head >= end) { S.playing = false; S.free = false; draw(); }
  } else if (!S.playing) S.free = false;
  if (S.roll && !map.isMoving()) { const { points } = S.roll, all = points.at(-1)[1]; S.roll.m = (S.roll.m + gone * (6 + 26 * Math.min(1, S.roll.m / 60))) % (all + 12); const m = Math.min(all, S.roll.m), k = Math.max(1, points.findIndex(([, d]) => d >= m)), [a, x] = points[k - 1], [b, y] = points[k], part = (m - x) / (y - x || 1); board.setLngLat([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]).setRotation(bearing(a, b)).addTo(map); }
  if (wave) { const part = (now - wave.began - 400) / 2400; streets.wave = Math.max(0, Math.min(1, part)) * wave.reached; streets.tail = wave.reached * 0.12; streets.waveFade = part > 1 ? Math.max(0, 1 - (part - 1) * 1.6) : 1; if (part > 1) streets.grow = Math.min(1, (part - 1) * 2.4); if (part > 1.7) { wave = null; streets.wave = -1; streets.grow = 1; } map.triggerRepaint(); }
  if (!calm) streets.time = now / 1000;
}
dress(); dots(); draw(); requestAnimationFrame(frame);
reports.paint(); showOutside("trees");
const tellSky = () => { if (!roll.isRolling() && !S.page && !S.item && !S.adding && !S.done && !S.playing && !drawer.isTyping() && ((S.tab === "find" && S.home) || (S.tab === "go" && !S.tune))) draw(); };
live.changed(() => { feelRain(); paintWorks(); tellSky(); }); live.start();
setInterval(() => { if (document.visibilityState === "visible" && feelRain()) tellSky(); }, 60000);
lore.ready.then(() => { if (lore.photoCount()) draw(); });
// The credits are open at first and fold up behind their button.
setTimeout(() => document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"), bottomPanel() ? 0 : 6000);
new ResizeObserver(() => strip?.paint()).observe($("panel"));
const theirs = me.fromLink(location.hash); if (theirs) { history.replaceState(null, "", location.href.split("#")[0]); S.offer = theirs; setMine("ways"); }
const shared = known.fromLink(location.hash); if (shared) { history.replaceState(null, "", location.href.split("#")[0]); open({ at: shared.at, shared }); }
store.trouble.tell = (error) => { console.error(error); say("This could not be saved: " + error.message, 10); };
map.once("idle", () => fetchRest().catch((error) => console.warn("Not everything is here yet:", error.message)));
setTimeout(() => fetchRest().catch(() => {}), 8000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((error) => console.warn("No offline start:", error.message));
// For trying things out in the browser's console.
window.skatemap = { store, live, reports, report, show, showOutside, streetAt, startRoll, setYou, facts: lore, hang, openThing, shareList, setFocus, dots, dress, photograph, me, setMine, setProfile, setWish, tryTrips, S, known, map, $, setTab, setPage, open, go, play, startAdding, showSearch, search, close, nextCheck, town, get route() { return route; } };

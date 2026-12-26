// The garage: what you ride big in the middle, you beside it, and one button that brings you to places to use it.
// Drawings of boards, skates, bikes and shoes come from the older skate app (js/guide/boards.js); a scooter, a surfboard and everybody in people.js are ours.
import * as store from "./app/js/store.js";
import * as phone from "./app/js/guide/city.js";
import * as you from "./app/js/guide/you.js";
import { GEAR_KINDS, BOARDS, NO_WHEELS, TYPES, partsOf, fieldOf, valueOf, isSure, setPart, forgetPart, setType, typeOf, saysPart, describeGear } from "./app/js/gear.js";
import { deckView, sideBits, fits, isBoard, spec, STICKERS, stickerSign, ART, RUBBER, METALS, wheelsNow, metalNow, COLOURS, lookOf } from "./app/js/guide/boards.js";
import { distance } from "./app/js/routes.js";
import { at, isHole } from "./app/js/ride.js";
import { person, face, WHO, SKINS, HAIRS, STYLES, SHIRTS, EXTRAS, brick } from "./people.js";
import * as pocket from "./pocket.js";
import { metresBetween } from "./app/js/network.js";

const INK = "#1d2129", svg = (inner, view, name = "") => { const one = document.createElementNS("http://www.w3.org/2000/svg", "svg"); one.setAttribute("viewBox", view); one.setAttribute("aria-hidden", "true"); if (name) one.setAttribute("class", name); if (typeof inner === "string") one.innerHTML = inner; else one.append(...inner.flat(9).filter(Boolean)); return one; };
STICKERS.brick = ["Brick", brick];
const upper = (s) => s[0].toUpperCase() + s.slice(1), LIKE_OURS = ["scooter", "escooter", "surfboard"], COLOUR = { scooter: "mint", escooter: "cobalt", surfboard: "canary" };
const paintOf = (gear) => (LIKE_OURS.includes(gear.kind) ? COLOURS[gear.colour] ?? COLOURS[COLOUR[gear.kind]] : lookOf(gear)), colourOf = (gear) => (LIKE_OURS.includes(gear.kind) ? (COLOURS[gear.colour] ? gear.colour : COLOUR[gear.kind]) : lookOf(gear).colour);

// ================================================================ drawings, all in a box of 160 by 96 on its lower edge

const line = (d, c, w) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>', ring = (x, y, r, f, w = 2.5) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '" stroke="' + INK + '" stroke-width="' + w + '"/>';
function scooterBits(gear) {
  const { main } = paintOf(gear), r = Math.max(8, Math.min(18, gear.wheel * 0.068)), y = 95 - r, big = gear.kind === "escooter", x1 = 36, x2 = 122, deck = y - (big ? 1 : -1), tyre = gear.air ? 5 : 3;
  return line("M" + (x1 + 4) + " " + deck + "H" + (x2 - 22) + "L" + (x2 - 8) + " " + (y - r - 7), INK, big ? 13 : 10) + line("M" + (x2 - 1) + " " + y + "L" + (x2 - 14) + " 8", INK, 7.5) + line("M" + (x2 - 1) + " " + y + "L" + (x2 - 14) + " 8", "#a9b0bc", 4) + line("M" + (x1 + 4) + " " + deck + "H" + (x2 - 22) + "L" + (x2 - 8) + " " + (y - r - 7), main, big ? 9 : 6)
    + line("M" + (x2 - 26) + " 7H" + (x2 - 2), INK, 6) + line("M" + (x2 - 26) + " 7h6M" + (x2 - 8) + " 7h6", main, 3) + (big ? ring(x2 - 10, 20, 3.5, "#ffd447", 1.5) : line("M" + (x1 - r - 1) + " " + (y - r + 2) + "Q" + x1 + " " + (y - r - 9) + " " + (x1 + r) + " " + (y - r), INK, 3.5)) + (gear.suspension ? line("M" + (x2 - 6) + " " + (y - r - 1) + "l5 -2m-4 6l5 -2", "#ffd447", 2) : "")
    + [x1, x2].map((x) => ring(x, y, r - tyre / 2, "#fff6e0", tyre) + ring(x, y, r * 0.42, "#a9b0bc", 0.1) + ring(x, y, r * 0.14, INK)).join("");
}
function surfBits(gear) {
  const { main, second } = paintOf(gear), long = valueOf(gear, "long"), half = 26 + (long / 132) * 50, body = typeOf(gear) === "body", wide = body ? 15 : 10 + valueOf(gear, "litres") / 15, y = 94 - wide * 1.0, a = 80 - half, b = 80 + half, id = "surf-" + gear.id.replace(/\W/g, "");
  const shape = body ? "M" + a + " " + (y - wide * 0.8) + "Q80 " + (y - wide * 1.3) + " " + b + " " + (y - wide * 0.55) + "V" + (y + wide * 0.55) + "Q80 " + (y + wide * 1.3) + " " + a + " " + (y + wide * 0.8) + "z" : "M" + a + " " + y + "C" + (a + half * 0.35) + " " + (y - wide * 1.2) + " " + (80 + half * 0.4) + " " + (y - wide * 1.25) + " " + b + " " + y + "C" + (80 + half * 0.4) + " " + (y + wide * 1.25) + " " + (a + half * 0.35) + " " + (y + wide * 1.2) + " " + a + " " + y + "z";
  const fins = { none: [], single: [0], twin: [-5, 5], three: [-5, 0, 5], four: [-7, -3, 3, 7] }[valueOf(gear, "fins")] ?? [];
  return '<clipPath id="' + id + '"><path d="' + shape + '"/></clipPath><path d="' + shape + '" fill="#fffdf7"/><g clip-path="url(#' + id + ')"><rect x="' + (a + half * 0.45) + '" y="20" width="' + half * 0.45 + '" height="80" fill="' + main + '"/><rect x="' + (a + half * 1.05) + '" y="20" width="' + half * 0.17 + '" height="80" fill="' + second + '"/></g>' + (body ? "" : line("M" + (a + 3) + " " + y + "H" + (b - 3), "#00000044", 1.2)) + fins.map((f) => line("M" + (a + 7 + Math.abs(f)) + " " + (y + f) + "h6", INK, 2.4)).join("") + '<path d="' + shape + '" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
}
const bits = (gear) => (gear.kind === "surfboard" ? surfBits(gear) : LIKE_OURS.includes(gear.kind) ? scooterBits(gear) : sideBits(gear));
export const small = (gear) => svg(bits(gear), "0 -4 160 102", "side");
const nested = (inner, x, y, w, hh, view) => { const one = svg(inner, view); one.setAttribute("x", x); one.setAttribute("y", y); one.setAttribute("width", w); one.setAttribute("height", hh); return one; };

// ================================================================ you

const me = () => (phone.garage.me ??= { who: null, skin: "tan", hair: "dark", style: "short", shirt: "yellow", chair: false, on: [], picture: null });
export const chosen = () => !!me().who;
export const myFace = () => face(me());

// ================================================================ how far together, and what you found by going

const GROUPS = { asphalt: ["Asphalt", "#8f96a1"], tiles: ["Tiles", "#dccfa8"], bricks: ["Bricks", "#d98d73"], cobbles: ["Cobbles", "#776d64"], loose: ["Loose ground", "#d3bd90"], open: ["Not known", "#e3e5ea"] };
const GROUP_OF = { asphalt: "asphalt", sealed: "asphalt", concrete: "asphalt", concrete_slabs: "asphalt", rubber: "asphalt", tiles: "tiles", bricks: "bricks", concrete_blocks: "bricks", blocks: "bricks", decorative: "bricks", cobbles: "cobbles", rough_cobbles: "cobbles", compacted: "loose", fine_gravel: "loose", gravel: "loose", dirt: "loose", sand: "loose", grass: "loose", woodchips: "loose", unpaved: "loose" };
const walked = new WeakMap();
// One ride: metres per kind of ground, the streets, and how often it went over a bridge. The street is the closest one, so it is an estimate.
function alongRide(ride) {
  const key = ride; if (walked.has(key)) return walked.get(key); const { network, after } = phone, out = { ground: {}, streets: new Set(), bridges: 0 }; let on = false;
  for (let k = 1; k < ride.points.length; k++) {
    const [a, b] = [ride.points[k - 1], ride.points[k]]; if (isHole(a, b)) { on = false; continue; } const near = network.nearest([(a.lng + b.lng) / 2, (a.lat + b.lat) / 2], 15), group = near ? GROUP_OF[after.paving(near.street)] ?? "open" : "open";
    out.ground[group] = (out.ground[group] ?? 0) + metresBetween(at(a), at(b)); if (near && network.name(near.street)) out.streets.add(network.name(near.street)); const bridge = !!near && !!(network.may[near.street] & 8); if (bridge && !on) out.bridges++; on = bridge;
  }
  walked.set(key, out); return out;
}
const sumOf = (rides) => rides.map(alongRide).reduce((all, one) => { for (const [key, m] of Object.entries(one.ground)) all[key] = (all[key] ?? 0) + m; return all; }, {});
// What you wear is found by going places. Counted here, on this device. Never for speed, and never for sharing something.
export function found() {
  const rides = phone.myRides(), all = rides.map(alongRide), ground = sumOf(rides);
  const count = { bridges: all.reduce((s, one) => s + one.bridges, 0), bricks: Math.floor((ground.bricks ?? 0) / 1000), stories: new Set(rides.flatMap((one) => ui.passed(one.points).map((story) => story.id))).size, streets: new Set(all.flatMap((one) => [...one.streets])).size };
  return Object.entries(EXTRAS).map(([id, one]) => ({ id, ...one, now: Math.min(one.of, count[one.count]), done: count[one.count] >= one.of }));
}

// ================================================================ the pages

let ui = null;
const GO = { skateboard: ["Let’s skate", "skate"], cruiser: ["Let’s skate", "skate"], longboard: ["Let’s skate", "skate"], inline: ["Let’s roll", "smooth"], bike: ["Let’s ride", "ride"], scooter: ["Let’s ride", "ride"], escooter: ["Let’s ride", "ride"], shoes: ["Let’s walk", "walk"], surfboard: ["Show me the waves", "waves"] };
const PATCH = {
  Asphalt: '<rect width="40" height="24" rx="6" fill="#8f96a1"/>' + line("M6 12h7M18 12h7M30 12h5", "#fffdf7", 2),
  Tiles: '<rect width="40" height="24" rx="6" fill="#cbbd98"/>' + [0, 1, 2, 3].flatMap((x) => [0, 1].map((y) => '<rect x="' + (2 + x * 9.3) + '" y="' + (2 + y * 10.3) + '" width="8.3" height="9.3" rx="1.5" fill="#eadfc2"/>')).join(""),
  Bricks: '<rect width="40" height="24" rx="6" fill="#b0705a"/>' + [[2, [2, 13.5, 25]], [9, [2, 8, 19.5, 28]], [16, [2, 13.5, 25]]].flatMap(([y, xs]) => xs.map((x) => '<rect x="' + x + '" y="' + y + '" width="10" height="5.8" rx="1.2" fill="#d98d73"/>')).join(""),
  Cobbles: '<rect width="40" height="24" rx="6" fill="#776d64"/>' + [0, 1, 2, 3].flatMap((x) => [0, 1, 2].map((y) => '<ellipse cx="' + (6 + x * 9.3 + (y % 2) * 2) + '" cy="' + (5 + y * 7) + '" rx="4.2" ry="3" fill="#a89c90"/>')).join(""),
};
const SMILE = '<circle cx="12" cy="12" r="10" fill="#ffc52e"/><ellipse cx="8.5" cy="10" rx="1.300" ry="1.700" fill="#1d2129"/><ellipse cx="15.5" cy="10" rx="1.300" ry="1.700" fill="#1d2129"/>' + line("M7.500 14.500q4.500 4 9 0", INK, 1.7), WHEEL = '<circle cx="12" cy="12" r="11" fill="#1d2129"/><circle cx="12" cy="12" r="8.800" fill="#fffdf7"/><circle cx="12" cy="12" r="3.500" fill="#e5432f"/>', PLUS = '<circle cx="12" cy="12" r="10.500" fill="#dfe3ff"/>' + line("M12 7v10M7 12h10", "#2a2cff", 2.6);

export function setup(given) {
  ui = given; const { h, PAGES, open, render, fact, slide, say } = ui, save = () => { you.saveGear(); ui.changed(); }, again = () => { save(); ui.replan(); render(); };
  const tag = (kind) => h("span", { class: "tag " + kind }, { routes: "Changes your routes", learn: "Saved, to learn from", looks: "Just for looks" }[kind]);
  const feelsPart = (gear) => (NO_WHEELS.includes(gear.kind) ? null : h("div", { class: "four" }, you.feelings(gear).map(([name, , word]) => h("div", {}, svg(PATCH[name], "0 0 40 24"), h("b", {}, name), h("small", {}, word)))));
  const dots = (name, colours, now, set) => h("div", { class: "dots" }, h("b", {}, name), h("div", {}, Object.entries(colours).map(([id, c]) => h("button", { style: "--c:" + (c.main ?? c), title: c.label ?? upper(id), "aria-label": name + ": " + (c.label ?? id), "aria-pressed": String(id === now), onclick: () => set(id) }))));

  // -------- the room
  const step = (by) => { const k = (you.gears.indexOf(you.gear()) + by + you.gears.length) % you.gears.length; you.ride(you.gears[k]); again(); };
  // What is under your finger in the drawing: the wheels below, the deck or the frame above.
  const tapped = (gear, low) => { const ids = partsOf(gear).map((one) => one.id); return low ? ["wheels", "tyres"].find((id) => ids.includes(id)) ?? ids[0] : ["deck", "frame", "boot"].find((id) => ids.includes(id)) ?? ids[0]; };
  function room(gear, alone = false) {
    const wall = '<rect width="390" height="194" fill="#e8edf3"/><rect y="194" width="390" height="68" fill="#d8d2c6"/>' + (alone ? "" : '<rect x="22" y="20" width="92" height="62" rx="6" fill="#d3dbe5"/><rect x="28" y="26" width="38" height="50" rx="3" fill="#bfe0f2"/><rect x="70" y="26" width="38" height="50" rx="3" fill="#bfe0f2"/><path d="M28 76V62q18-14 38 0v14zM70 76V60q18 8 38-3v19z" fill="#9cc77c"/><rect x="262" y="56" width="104" height="5" rx="2" fill="#c98a55"/><rect x="270" y="32" width="9" height="24" rx="2" fill="#e5432f"/><rect x="283" y="38" width="9" height="18" rx="2" fill="#ffc52e"/><circle cx="312" cy="45" r="11" fill="#fffdf7"/><circle cx="312" cy="45" r="4" fill="#7b8494"/><rect x="332" y="36" width="24" height="20" rx="3" fill="#5b9c8a"/>');
    const scene = svg(wall, "0 0 390 262", "scene"), thing = nested(bits(gear), alone ? 62 : 146, alone ? 60 : 86, alone ? 266 : 226, alone ? 160 : 136, "0 0 160 96"), shadow = svg('<ellipse cx="' + (alone ? 195 : 258) + '" cy="' + (alone ? 221 : 222) + '" rx="' + (alone ? 112 : 92) + '" ry="7" fill="#1d212922"/>' + (alone ? "" : '<ellipse cx="78" cy="238" rx="46" ry="7" fill="#1d212922"/>'), "0 0 390 262");
    shadow.setAttribute("width", 390); shadow.setAttribute("height", 262); scene.append(shadow); const parts = [];
    if (isBoard(gear) && alone) { thing.setAttribute("x", 140); const deck = deckView(gear, you.kilometres(gear)); deck.setAttribute("x", 28); deck.setAttribute("y", 12); deck.setAttribute("width", 112); deck.setAttribute("height", 238); thing.setAttribute("width", 236); parts.push(deck); }
    if (!alone) { const own = nested(person(me()), 14, 62, 128, 182, "0 4 100 136"); own.style.cursor = "pointer"; own.addEventListener("click", () => open({ kind: "me" })); parts.push(own); }
    thing.style.cursor = "pointer"; thing.addEventListener("click", (event) => { const box = thing.getBoundingClientRect(); open({ kind: "part", id: tapped(gear, event.clientY > box.top + box.height * 0.6) }); }); scene.append(...parts, thing);
    const many = you.gears.length > 1 && !alone, box = h("div", { class: "room" }, scene, many ? h("button", { class: "turn left", "aria-label": "The one before", onclick: () => step(-1) }, "‹") : null, many ? h("button", { class: "turn right", "aria-label": "The next one", onclick: () => step(1) }, "›") : null, many ? h("div", { class: "where" }, you.gears.map((one) => h("i", { class: one === gear ? "on" : "" }))) : null);
    if (many) { let from = null; box.onpointerdown = (e) => { from = e.clientX; }; box.onpointerup = (e) => { const gone = from === null ? 0 : e.clientX - from; from = null; if (Math.abs(gone) > 45) { box.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true }); step(gone < 0 ? 1 : -1); } }; }
    return box;
  }
  const together = (gear) => {
    const mine = phone.myRides().filter((one) => one.gear === gear.id), metres = Object.values(sumOf(mine)).reduce((s, m) => s + m, 0); if (!metres) return h("p", { class: "soft" }, "No journeys on it yet. Tap Go when you leave, and see here what you went over together."); const ground = Object.entries(sumOf(mine)).sort((a, b) => (a[0] === "open") - (b[0] === "open") || b[1] - a[1]), all = ground.reduce((s, [, m]) => s + m, 0) || 1;
    return h("section", {}, h("h2", {}, distance(metres) + " together"), h("div", { class: "went" }, ground.map(([key, m]) => h("i", { style: "width:" + (m / all) * 100 + "%;background:" + GROUPS[key][1], title: GROUPS[key][0] }))), h("p", { class: "soft" }, ground.map(([key, m]) => distance(m) + " " + GROUPS[key][0].toLowerCase()).join(", ") + ". Estimated: each piece counts for the street closest to it."));
  };
  const waysPart = (gear) => (gear.kind === "surfboard" ? null : h("section", {}, h("h2", {}, "How you like to ride it"), h("div", { class: "wayslist" }, you.profiles.map((one) => h("div", {}, h("button", { class: "pickway", "aria-pressed": String(one === you.active()), onclick: () => { you.choose(one); again(); } }, h("b", {}, one.name), h("small", {}, you.saysWay(one))), h("button", { class: "chip", "aria-label": "Change " + one.name, onclick: () => open({ kind: "way", id: one.id }) }, "Edit")))), h("div", { class: "chips" }, h("button", { class: "chip", onclick: () => { const made = you.addProfile({ name: "New way", wish: { ...you.active().wish }, likes: [...you.active().likes] }); ui.replan(); open({ kind: "way", id: made.id }); } }, "+ New way"), h("button", { class: "chip", onclick: () => { you.originals(); again(); say("The first ways of this " + GEAR_KINDS[gear.kind].label.toLowerCase() + " are back. Your own ways stayed."); } }, "Bring back the originals"))));

  PAGES.garage = () => {
    const gear = you.gear(), [word, use] = GO[gear.kind], can = ui.can(use);
    return [h("h1", {}, "Garage"), room(gear), h("div", { class: "called" }, h("div", {}, h("b", {}, gear.name), h("small", {}, describeGear(gear) + (partsOf(gear).filter((one) => one.routes).some((one) => one.keys.some((key) => isSure(gear, key))) || NO_WHEELS.includes(gear.kind) ? "" : ", a guess"))), h("button", { class: "chip", onclick: () => open({ kind: "setup" }) }, "Rename")), can ? h("button", { class: "main", onclick: () => open({ kind: "use", id: use }) }, word) : null,
      h("div", { class: "tiles" }, h("button", { onclick: () => open({ kind: "setup" }) }, svg(WHEEL, "0 0 24 24"), "Setup"), h("button", { onclick: () => open({ kind: "looks" }) }, svg(SMILE, "0 0 24 24"), "Looks"), h("button", { onclick: () => open({ kind: "me" }) }, myFace(), "You"), h("button", { onclick: () => open({ kind: "newthing" }) }, svg(PLUS, "0 0 24 24"), "Add")),
      NO_WHEELS.includes(gear.kind) ? null : h("section", {}, h("h2", {}, "How the ground feels on it"), feelsPart(gear)), gear.kind === "surfboard" ? null : together(gear), waysPart(gear),
      gear.kind === "surfboard" ? null : h("button", { class: "phoneline", onclick: () => open({ kind: "pocket" }) }, h("span", {}, h("small", {}, "Your phone while you ride"), h("b", {}, pocket.phoneSays(gear) || "Not known yet")), h("em", {}, pocket.phoneSays(gear) ? "Change" : "Say it")),
      ui.about(), you.gears.length > 1 ? h("button", { class: "quiet", onclick: () => { if (confirm("Take “" + gear.name + "” out of your garage? Its journeys stay.")) { you.removeGear(gear); again(); } } }, "Take " + gear.name + " out of the garage") : null];
  };

  // -------- the setup, part by part
  const rowOf = (gear, one) => { const known = one.keys.filter((key) => isSure(gear, key)), text = (known.length ? known : one.keys).map((key) => saysPart(gear, key)).filter(Boolean).join(", "); return h("button", { class: "partrow", onclick: () => open({ kind: "part", id: one.id }) }, h("i", { class: one.routes ? "routes" : "learn" }), h("b", {}, one.label), h("span", { class: known.length ? "" : "guess1" }, known.length ? text : text ? text + ", a guess" : "Not known"), h("em", {}, "›")); };
  PAGES.setup = () => {
    const gear = you.gear(), types = Object.entries(TYPES[gear.kind]);
    return [h("input", { class: "text", value: gear.name, maxlength: 30, "aria-label": "Its name", onchange: (e) => { gear.name = e.target.value.trim() || "My " + GEAR_KINDS[gear.kind].label.toLowerCase(); save(); render(); } }), room(gear, true),
      types.length > 1 ? h("section", {}, h("div", { class: "chips" }, types.map(([id, [name]]) => h("button", { class: "chip", "aria-pressed": String(gear.type === id), onclick: () => { setType(gear, id); again(); } }, name))), h("p", { class: "soft" }, "Pick what is closest and you get a normal setup. Then change only what you know.")) : null,
      h("div", { class: "partslist" }, partsOf(gear).map((one) => rowOf(gear, one))), ((list) => (list.length ? h("div", { class: "fits" }, list.map(([good, text]) => h("p", { class: good ? "" : "no" }, (good ? "✓ " : "! ") + text)), h("small", {}, "A rule of thumb, with the sizes above.")) : null))(fits(gear)), feelsPart(gear),
      h("p", { class: "key" }, partsOf(gear).some((one) => one.routes) ? [h("i", { class: "routes" }), "changes your routes now"] : null, h("i", { class: "learn" }), "saved, to learn from"), h("p", { class: "soft" }, "Every journey keeps the setup of that day. What you never set is kept as “not known”. We do not know yet what the yellow parts do to a journey: that takes many journeys."),
      h("div", { class: "chips" }, h("button", { class: "chip", onclick: () => open({ kind: "looks" }) }, "Looks"), h("button", { class: "chip", onclick: () => { const copy = { ...structuredClone(gear), id: undefined, name: (gear.name + " 2").slice(0, 30) }, made = you.addGear(gear.kind), { id } = made; Object.assign(made, copy, { id }); phone.garage.ways[id] = structuredClone(phone.garage.ways[gear.id]); you.ride(made); again(); say("Copied. Change this one, " + gear.name + " stays as it is."); } }, "Copy this setup"))];
  };
  PAGES.part = ({ id }) => {
    const gear = you.gear(), one = partsOf(gear).find((each) => each.id === id); if (!one) return [h("p", {}, "This one does not have that part.")];
    const set = (key, value) => { setPart(gear, key, value); if (one.routes) again(); else { save(); render(); } };
    const field = (key) => {
      const about = fieldOf(gear, key), value = valueOf(gear, key), sure = isSure(gear, key), foot = sure ? h("button", { class: "link", onclick: () => { forgetPart(gear, key); again(); } }, "I don’t know this") : h("small", {}, about.note ? "Not known yet" : "Not known yet. This is a usual one.");
      if (about.note) return h("section", {}, h("textarea", { maxlength: 200, placeholder: about.note, "aria-label": about.label, onchange: (e) => { const text = e.target.value.trim(); if (text) set(key, text); else { forgetPart(gear, key); save(); render(); } } }, value ?? ""), foot);
      if (about.list) return h("section", {}, h("h2", {}, about.label), h("div", { class: "chips" + (sure ? "" : " unsure") }, about.list.map(([v, name]) => h("button", { class: "chip", "aria-pressed": String(v === value), onclick: () => set(key, v) }, name))), foot);
      return h("section", { class: sure ? "" : "unsure" }, slide(about.label, value, about.low, about.high, about.step, about.says, (v) => set(key, v)), sure ? foot : h("div", { class: "chips" }, foot, h("button", { class: "link", onclick: () => set(key, value) }, "That is right")));
    };
    return [h("div", { class: "head" }, h("h1", {}, one.label), tag(one.routes ? "routes" : "learn")), room(gear, true), one.keys.map(field), one.routes ? feelsPart(gear) : h("p", { class: "soft" }, "It goes along with every journey. What it does to a journey, nobody measured yet, so your routes do not use it."), ["wheels", "riser", "trucks", "deck"].includes(id) ? fits(gear).filter(([good]) => !good).map(([, text]) => h("p", { class: "note bad" }, text + " A rule of thumb.")) : null, h("button", { class: "main", onclick: ui.back }, "Done")];
  };

  // -------- looks
  PAGES.looks = () => {
    const gear = you.gear(), wood = isBoard(gear), set = (key) => (v) => { gear[key] = v; save(); render(); }, list = gear.stickers ?? [], own = found().find((one) => one.id === "brick").done;
    return [h("div", { class: "head" }, h("h1", {}, "Looks"), tag("looks")), room(gear, true), dots(wood ? "Deck" : "Colour", COLOURS, colourOf(gear), set("colour")), wood || gear.kind === "inline" ? [dots("Wheels", RUBBER, wheelsNow(gear), set("wheels")), dots(wood ? "Trucks" : "Frame", METALS, metalNow(gear), set("metal"))] : null,
      wood ? [h("section", {}, h("h2", {}, "Graphic"), h("div", { class: "chips" }, Object.entries(ART).map(([id, { label }]) => h("button", { class: "chip", "aria-pressed": String(lookOf(gear).graphic === id), onclick: () => set("graphic")(id) }, label)))),
        h("section", {}, h("h2", {}, "Stickers"), h("div", { class: "stick" }, Object.keys(STICKERS).map((s) => { const locked = s === "brick" && !own; return h("button", { title: STICKERS[s][0], "aria-label": locked ? "Brick sticker, not found yet" : "Stick on: " + STICKERS[s][0], class: locked ? "locked" : "", onclick: () => { if (locked) return say("You find this one by riding 10 km of bricks."); const all = (gear.stickers ??= []); if (all.length >= 16) all.shift(); all.push({ s, x: 40 + Math.round(Math.random() * 40), y: 90 + Math.round(Math.random() * 76), r: Math.round(Math.random() * 50 - 25) }); save(); render(); } }, stickerSign(s)); })), list.length ? h("button", { class: "chip in", onclick: () => { list.pop(); save(); render(); } }, "Peel off the last one") : null),
        h("section", {}, h("h2", {}, "Write on it"), h("input", { class: "text", value: gear.tag ?? "", maxlength: 14, placeholder: "Your name, your crew", "aria-label": "Text on the deck", onchange: (e) => { gear.tag = e.target.value.trim(); save(); render(); } }))] : null, h("button", { class: "main", onclick: ui.back }, "Done")];
  };

  // -------- you
  PAGES.me = () => {
    const own = me(), set = (change) => { Object.assign(own, change); own.who ??= "person"; save(); render(); }, extras = found(), upload = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (e) => { const [one] = e.target.files; if (!one) return; try { set({ who: "picture", picture: await smaller(one) }); } catch { say("This picture could not be read. Try a JPG or PNG."); } } });
    return [h("div", {}, h("h1", {}, "You"), h("p", { class: "soft" }, "This is also you on the map. It stays in this browser.")), h("div", { class: "cast" }, Object.entries(WHO).map(([id, name]) => h("button", { "aria-pressed": String(own.who === id), onclick: () => set({ who: id }) }, svg(person({ ...own, who: id }), "0 4 100 136"), name)), h("button", { "aria-pressed": String(own.who === "picture"), onclick: () => (own.picture && own.who !== "picture" ? set({ who: "picture" }) : upload.click()) }, own.picture ? h("img", { src: own.picture, alt: "" }) : svg('<rect x="25" y="45" width="50" height="50" rx="10" fill="#fff"/>' + line("M50 84V58M40 67l10-10 10 10", "#2a2cff", 5), "0 4 100 136"), "Your picture"), upload),
      own.who === "picture" ? h("div", { class: "chips" }, h("button", { class: "chip", onclick: () => upload.click() }, "Another picture"), h("button", { class: "chip", onclick: () => set({ who: "person", picture: null }) }, "Throw it away")) : null,
      (own.who ?? "person") === "person" ? [dots("Skin", SKINS, own.skin, (skin) => set({ skin })), h("section", {}, h("h2", {}, "On your head"), h("div", { class: "chips" }, Object.entries(STYLES).map(([id, name]) => h("button", { class: "chip", "aria-pressed": String(own.style === id), onclick: () => set({ style: id }) }, name)))), own.style === "bald" ? null : dots(own.style === "scarf" || own.style === "cap" ? "Its colour" : "Hair", HAIRS, own.hair, (hair) => set({ hair }))] : null,
      ["pigeon", "gull", "picture"].includes(own.who) ? null : dots("Shirt", SHIRTS, own.shirt, (shirt) => set({ shirt })), ["person", null].includes(own.who) ? h("div", { class: "switches" }, h("button", { role: "switch", "aria-checked": String(!!own.chair), onclick: () => set({ chair: !own.chair }) }, h("span", {}, h("b", {}, "In a wheelchair"), h("small", {}, "Only the drawing. It does not change your routes.")), h("em", {}), h("i"))) : null,
      h("section", {}, h("div", { class: "head" }, h("h2", {}, "Extras to find"), tag("looks")), extras.map((one) => h("div", { class: "extra" + (one.done ? "" : " locked") }, svg(one.draw, "0 0 24 24"), h("span", {}, h("b", {}, one.name), h("small", {}, one.how)), !one.done ? h("em", {}, one.now + " of " + one.of) : one.id === "brick" ? h("em", {}, "Under Looks") : own.who === "picture" ? h("em", {}, "Found") : h("button", { class: "chip", "aria-pressed": String(own.on.includes(one.id)), onclick: () => set({ on: own.on.includes(one.id) ? own.on.filter((id) => id !== one.id) : [...own.on, one.id] }) }, own.on.includes(one.id) ? "Take off" : "Put on"))), h("p", { class: "soft" }, "Counted from the journeys on this device. You don’t have to share anything for them.")),
      own.who ? h("button", { class: "chip in", onclick: () => { own.who = null; save(); render(); } }, "Show me as a blue dot again") : null, h("button", { class: "main", onclick: ui.back }, "Done")];
  };
  // -------- something new
  PAGES.newthing = () => [h("h1", {}, "What do you want to add?"), h("div", { class: "rack" }, Object.entries(GEAR_KINDS).map(([kind, one]) => h("button", { onclick: () => { you.addGear(kind); ui.replan(); ui.changed(); ui.instead({ kind: "setup" }); } }, small({ id: kind, kind, ...one }), one.label)))];

  // -------- one way to go
  PAGES.way = (page) => {
    const one = you.profiles.find((each) => each.id === page.id), gear = you.gear(); if (!one) return [h("p", {}, "This way is not there any more.")]; page.top ??= [...you.strongest(one, 3), "smooth", "cars", "green"].filter((key, k, all) => all.indexOf(key) === k).slice(0, 3); const says = h("p", { class: "soft" }, you.saysWay(one)), top = page.top;
    const wish = (key) => { const [label, low, high, words] = you.WISHES[key]; return slide(label, one.wish[key], low, high, 1, words, (v) => { one.wish[key] = v; save(); ui.replan(); says.textContent = you.saysWay(one); }); }, others = you.gears.filter((each) => each !== gear && each.kind !== "surfboard");
    return [h("div", {}, h("input", { class: "text", value: one.name, maxlength: 30, "aria-label": "The name of this way", onchange: (e) => { one.name = e.target.value.trim() || one.name; save(); render(); } }), says, h("p", { class: "soft" }, "Only for " + gear.name + ".")), h("div", { class: "wishes" }, top.map(wish), wish("detour")),
      h("details", { open: !!page.more, ontoggle: (e) => { page.more = e.target.open; } }, h("summary", {}, "More"), h("div", {}, Object.keys(you.WISHES).filter((key) => key !== "detour" && !top.includes(key)).map(wish), one.wish.spots > 1 || page.likes ? h("section", {}, h("h2", {}, "Which spots"), h("div", { class: "chips" }, Object.entries(you.LIKES).map(([key, name]) => h("button", { class: "chip", "aria-pressed": String(one.likes.includes(key)), onclick: () => { page.likes = true; one.likes = one.likes.includes(key) ? one.likes.filter((k) => k !== key) : [...one.likes, key]; again(); } }, name))), h("p", { class: "soft" }, one.likes.length ? "" : "None chosen means all of them.")) : null)),
      others.length ? h("section", {}, h("h2", {}, "Copy to another thing"), h("div", { class: "chips" }, others.map((each) => h("button", { class: "chip", onclick: () => { you.addProfile(one, each); say("“" + one.name + "” is now also on " + each.name + "."); } }, each.name)))) : null,
      h("div", { class: "row" }, h("button", { class: "main", onclick: () => { you.choose(one); ui.replan(); ui.back(); } }, "Use it"), you.profiles.length > 1 ? h("button", { class: "quiet", onclick: () => { const at = you.profiles.indexOf(one), was = you.active(); you.removeProfile(one); ui.replan(); ui.back(); say("“" + one.name + "” is gone.", ["Undo", () => { phone.garage.ways[gear.id].list.splice(at, 0, one); phone.garage.ways[gear.id].now = was.id; save(); ui.replan(); render(); }]); } }, "Delete") : null)];
  };

  // -------- places to use it
  PAGES.use = ({ id }) => {
    const gear = you.gear(), { title, says, list, from, more } = ui.places(id);
    return [h("div", { class: "head" }, h("div", {}, h("h1", {}, title), h("p", { class: "soft" }, says))), more ?? null, h("div", { class: "uses" }, list.map((one) => h("div", {}, h("button", { class: "names", onclick: () => ui.show(one.of) }, one.picture, h("span", {}, h("b", {}, one.name), one.says ? h("small", {}, one.says) : null)), h("button", { class: "chip", "aria-label": "Take me to " + one.name, onclick: () => ui.takeMe(one.to) }, h("span", {}, "Take me here"), h("small", {}, one.far))))), list.length ? null : h("p", {}, "Nothing we know of close to here."), from, h("button", { class: "chip in", onclick: () => open({ kind: "garage" }) }, "Back to " + gear.name)];
  };
}
// Your own picture, made small on this device: 240 by 240, cut around the middle.
async function smaller(file) { const bitmap = await createImageBitmap(file), side = Math.min(bitmap.width, bitmap.height), canvas = document.createElement("canvas"); canvas.width = canvas.height = 240; canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 240, 240); return canvas.toDataURL("image/jpeg", 0.85); }

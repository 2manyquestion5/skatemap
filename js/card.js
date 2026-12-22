// The card of a street or a place: what is known about it, how sure that is, and what is yours.

import { SIGNS } from "./drawings.js";
import { sights } from "./look.js";
import { fill, make } from "./page.js";
import { metresBetween } from "./network.js";
import { STATES, groundOf } from "./roughness.js";
import { distance, trafficOn, BUSY } from "./routes.js";
import { sample } from "./strip.js";

const SURE = { 1: "sources disagree", 2: "likely", 3: "sure" };
const NEARBY = 250;        // metres, for skate places
const ON_THE_STREET = 40;  // metres, for your own notes and photos
const readable = (word) => word.replaceAll("_", " ");
const roughWord = (value) => (value < 2 ? "Very smooth" : value < 3.5 ? "Smooth" : value < 5 ? "Medium" : value < 7 ? "Rough" : "Very rough");

function row(label, value, note) {
  return make("div", { class: "fact" }, make("span", {}, label), make("b", {}, value), note && make("small", {}, note));
}

function howKnown(roughness, i) {
  const n = roughness.similar[i], rides = roughness.rides[i];
  return {
    measured: "felt on " + rides + (rides === 1 ? " ride" : " rides") + " of yours",
    reported: "reported by a mapper",
    predicted: n ? "predicted from " + n + " similar street" + (n === 1 ? "" : "s") : "a guess from the paving alone",
    unknown: "nobody knows; this is a neutral guess",
  }[STATES[roughness.state[i]]];
}

function roughnessRow(roughness, i) {
  const value = roughness.value[i];
  return row("Roughness", roughness.state[i] === 0 ? "Unknown" : roughWord(value) + ", " + value.toFixed(1) + " of 10", howKnown(roughness, i));
}

function factRow(network, label, name, i, words = {}) {
  const word = network.fact(name, i);
  if (!word) return row(label, "Unknown");
  const { source, sure } = network.origin(name, i);
  return row(label, words[word] ?? readable(word), source.name + ", " + SURE[sure]);
}

export function streetFacts(network, roughness, i, corrected) {
  const traffic = trafficOn(network, i), speed = network.speed[i];
  return [
    corrected ? row("Surface", readable(corrected), "corrected by you") : factRow(network, "Surface", "paving", i),
    roughnessRow(roughness, i),
    row("Cars", traffic === 0 ? "None" : traffic <= 0.35 ? "Calm" : traffic < BUSY ? "Some" : "Busy",
      traffic ? "from the kind of road" + (speed ? " and its limit of " + speed + " km/h" : "") : null),
    factRow(network, "Sidewalk", "sidewalk", i, { none: "No", one: "Yes", both: "On both sides", own: "On the map as its own path" }),
    network.fact("sidewalk_paving", i) && factRow(network, "Sidewalk surface", "sidewalk_paving", i),
    network.kind(i) !== "cycleway" && factRow(network, "Bike lane", "bike_lane", i, { none: "No", bike_street: "Bike street" }),
    factRow(network, "Light", "lit", i, { yes: "Lit", no: "Not lit" }),
    row("Green", Math.round(network.green[i] * 100) + "% of it"),
    network.width[i] ? row("Width", network.width[i] / 10 + " m") : null,
  ];
}

const title = (name, close) => make("header", {}, make("h1", {}, name), make("button", { class: "round", "aria-label": "Close", onclick: close }, SIGNS.close()));
const goButtons = (actions) => make("div", { class: "row" }, make("button", { class: "main", onclick: () => actions.end("to") }, "Go here"),
  make("button", { onclick: () => actions.end("from") }, "Start here"));

// The picture on top. Tap it for the next one.
function look(pictures, name, actions, start) {
  const frame = make("button", { class: "frame" }), says = make("small", {}), dots = make("span", { class: "dots", "aria-hidden": "true" });
  let k = Math.min(start, Math.max(0, pictures.length - 1));
  const turn = () => {
    fill(frame, pictures.length ? pictures[k].show() : make("span", { class: "nothing" }, "Nobody took a picture here yet"));
    says.textContent = pictures[k]?.says ?? "";
    fill(dots, pictures.length > 1 && pictures.map((_, n) => make("i", { class: n === k && "on" })));
    frame.setAttribute("aria-label", (pictures[k]?.says ?? "No picture") + (pictures.length > 1 ? ". Show the next picture" : ""));
  };
  frame.onclick = () => { if (pictures.length > 1) { k = (k + 1) % pictures.length; turn(); } };
  turn();
  const camera = make("input", { type: "file", accept: "image/*", capture: "environment", "aria-label": "Take a photo of this street",
    onchange: (event) => event.target.files[0] && actions.photo(event.target.files[0]) });
  return make("div", { class: "look" }, frame, dots, make("div", { class: "under" }, make("h1", { class: "plate" }, name), says),
    make("button", { class: "round", "aria-label": "Close", onclick: actions.close }, SIGNS.close()), make("label", { class: "round snap" }, SIGNS.camera(), camera));
}

// What the signs along a street would say.
function signs(network, i) {
  const traffic = trafficOn(network, i), speed = network.speed[i], lit = network.fact("lit", i), lane = network.fact("bike_lane", i), side = network.fact("sidewalk", i);
  const one = (sign, text) => make("span", {}, sign(), text);
  return make("div", { class: "signs" },
    one(SIGNS.car, traffic === 0 ? "No cars" : (traffic <= 0.35 ? "Calm" : traffic < BUSY ? "Some cars" : "Busy") + (speed ? ", " + speed + " km/h" : "")),
    (network.kind(i) === "cycleway" || (lane && lane !== "none")) && one(SIGNS.bike, network.kind(i) === "cycleway" ? "Bike path" : lane === "bike_street" ? "Bike street" : "Bike lane"),
    side && side !== "none" && one(SIGNS.walk, "Sidewalk"),
    lit && one(SIGNS.lamp, lit === "yes" ? "Lit" : "Dark at night"),
    network.green[i] >= 0.3 && one(SIGNS.tree, "Green"));
}

const day = (time) => new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

export function showStreet(element, { network, roughness, felt, street, point, choice, corrected, spots, skatePlaces, rides, satellite, actions }) {
  const kind = readable(network.kind(street));
  const line = network.line(street);
  const beside = spots.filter((spot) => line.some((at) => metresBetween(at, [spot.lng, spot.lat]) <= ON_THE_STREET)
    || metresBetween(point, [spot.lng, spot.lat]) <= ON_THE_STREET);
  const near = skatePlaces.map((place) => ({ ...place, metres: metresBetween(point, place.point) }))
    .filter((place) => place.metres <= NEARBY).sort((a, b) => a.metres - b.metres);
  const mark = (value, label) => make("button", { "aria-pressed": String(choice === value), onclick: () => actions.mark(choice === value ? null : value) }, label);
  const pavings = make("select", { "aria-label": "Real surface", onchange: (event) => actions.correct(event.target.value || null) },
    make("option", { value: "" }, "Surface is right"),
    network.info.words.paving.map((word) => make("option", { value: word, selected: corrected === word }, readable(word))));
  const traffic = trafficOn(network, street), paving = roughness.paving(street), known = roughness.state[street] > 0;
  const surface = paving ? readable(paving) : "unknown surface";
  const mine = beside.filter((spot) => spot.kind === "Photo");
  // A photo of the side street is not a photo of this one.
  const pictured = beside.filter((spot) => network.nearest([spot.lng, spot.lat], 25)?.street === street);
  const more = element.querySelector("details.more")?.open;
  fill(element,
    look(sights({ network, street, point, paving, spots: pictured, satellite }), network.name(street) ?? "Unnamed " + kind, actions, 0),
    make("div", { class: "feel" }, make("p", { class: "lead" }, make("b", {}, known ? roughWord(roughness.value[street]) : "No idea how it feels"), " ", surface),
      make("p", { class: "quiet" }, known ? howKnown(roughness, street).replace(/^./, (letter) => letter.toUpperCase()) + "." : "Ride it and the app knows."),
      make("div", { class: "scene" }, sample({ rough: Math.min(10, roughness.value[street] * felt), traffic, green: network.green[street], ground: groundOf(paving) }, 360, 62))),
    signs(network, street),
    rides.length > 0 && make("details", { class: "past" }, make("summary", {}, "You rode here " + (rides.length === 1 ? "once" : rides.length + " times")),
      rides.map((ride) => make("button", { class: "link", onclick: () => actions.ride(ride) }, day(ride.started)))),
    goButtons(actions),
    make("div", { class: "row marks", role: "group", "aria-label": "For your routes" }, mark("prefer", "Love it"), mark("avoid", "Rather not"), mark("never", "Never")),
    beside.filter((spot) => spot.kind !== "Photo").map((spot) => spotLine(spot, actions)),
    make("button", { class: "link", onclick: actions.note }, "Add a note"),
    near.length > 0 && make("p", {}, "Skate places nearby: ", near.map((place, k) => [k ? ", " : "", make("button", { class: "link", onclick: () => actions.place(place) }, place.name + " (" + distance(place.metres) + ")")]).flat()),
    make("details", { class: "more", open: more }, make("summary", {}, "Everything known about it"),
      make("p", { class: "quiet" }, kind[0].toUpperCase() + kind.slice(1) + ", this piece is " + distance(network.length[street])),
      make("div", { class: "facts" }, streetFacts(network, roughness, street, corrected)),
      make("label", {}, "Is the surface wrong?", pavings),
      mine.map((spot) => make("p", {}, "Your photo of " + day(spot.added) + " ", make("button", { class: "link", onclick: () => actions.removeSpot(spot) }, "Delete"))),
      make("p", { class: "quiet" }, make("a", { href: "https://www.openstreetmap.org/way/" + network.way[street], target: "_blank", rel: "noopener noreferrer" },
        "See this street on openstreetmap.org"), " (opens their website)")));
}

export function spotLine(spot, actions) {
  const line = make("div", { class: "spot" }, make("b", {}, spot.name), " " + spot.kind, spot.notes && make("p", {}, spot.notes));
  if (spot.photo) {
    const image = make("img", { alt: "Photo of " + spot.name });
    image.onload = () => URL.revokeObjectURL(image.src);
    image.src = URL.createObjectURL(spot.photo);
    line.append(image);
  }
  line.append(make("button", { class: "link", onclick: () => actions.removeSpot(spot) }, "Delete"));
  return line;
}

export function showPlace(element, { place, spot, sources, actions }) {
  fill(element,
    title(place ? place.name : spot.name, actions.close),
    place && make("p", { class: "lead" }, [place.about, place.details].filter(Boolean).map((text) => readable(text)).join(": ")),
    goButtons(actions),
    spot && spotLine(spot, actions),
    place && make("button", { class: "link", onclick: actions.note }, "Add a note or photo"),
    place?.source && make("p", { class: "quiet" }, "Source: " + place.source.split(" ").map((id) => sources.find((one) => one.id === id)?.name ?? id).join(", ")));
}

// The garage: everything you ride, hanging on the wall, and everything else that is yours.

import * as store from "./store.js";
import { GEAR_KINDS, feel } from "./gear.js";
import { BOARDS, COLOURS, GRAPHICS, SIGNS, lookOf, sideView, wallView } from "./drawings.js";
import { readShared } from "./ideas.js";
import { metresBetween } from "./network.js";
import { fill, make, say } from "./page.js";
import { distance } from "./routes.js";
import { groundOf } from "./roughness.js";
import { sample } from "./strip.js";
import { showWishes } from "./wishes.js";

const date = (time) => new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const rideMetres = (ride) => ride.points.slice(1).reduce((sum, point, k) =>
  sum + metresBetween([ride.points[k].lng, ride.points[k].lat], [point.lng, point.lat]), 0);
const kilometres = (app, gear) => app.rides.filter((ride) => ride.gear === gear.id).reduce((sum, ride) => sum + rideMetres(ride), 0) / 1000;

// Six drawings to choose from: for the first start, and for something new on the wall.
export function kindPicker(onPick) {
  return make("div", { class: "kinds" }, Object.entries(GEAR_KINDS).map(([kind, { label, mode, ...specs }]) =>
    make("button", { onclick: () => onPick(kind) }, sideView({ kind, ...specs }), make("b", {}, label))));
}

// How three usual kinds of ground feel through these wheels.
function feelings(app, gear) {
  return [["asphalt", "road", "Asphalt"], ["tiles", "footpath", "Tiles"], ["bricks", "road", "Bricks"]].map(([paving, use, label]) => {
    const rough = Math.min(10, app.roughness.predict(paving, use).value * feel(gear));
    return make("figure", {}, sample({ rough, ground: groundOf(paving) }, 100, 34),
      make("figcaption", {}, make("b", {}, label), " " + (rough < 2 ? "glides" : rough < 3.5 ? "rolls well" : rough < 5 ? "hums" : rough < 7 ? "rattles" : "shakes you")));
  });
}

function workbench(app, gear, redraw) {
  const km = kilometres(app, gear), look = lookOf(gear), factor = app.roughness.factors.get(gear.id);
  const feelRow = make("div", { class: "feels" }, feelings(app, gear));
  const live = () => { redraw(); fill(feelRow, feelings(app, gear)); };
  const saved = () => app.gearChanged();
  const dial = (name, label, low, high, word) => {
    const output = make("output", {}, word(gear[name]));
    return make("div", { class: "slider" }, make("label", {}, make("span", {}, label), output),
      make("input", { type: "range", min: low, max: high, value: gear[name], "aria-label": label, onchange: saved,
        oninput: (event) => { gear[name] = Number(event.target.value); output.textContent = word(gear[name]); live(); } }));
  };
  const tick = (name, label) => make("label", { class: "check" }, make("input", { type: "checkbox", checked: gear[name],
    onchange: (event) => { gear[name] = event.target.checked; live(); saved(); } }), label);
  const choice = (name, value, chosen, label, ...inside) => make("button", { "aria-label": label, title: label, "aria-pressed": String(chosen), onclick: (event) => {
    gear[name] = value;
    for (const other of event.currentTarget.parentElement.children) other.setAttribute("aria-pressed", String(other === event.currentTarget));
    live();
    app.dress();
    saved();
  } }, ...inside);
  return [
    make("input", { class: "name", "aria-label": "Name", value: gear.name, maxlength: 24, onchange: (event) => {
      gear.name = event.target.value = event.target.value.trim() || gear.name;
      saved();
    } }),
    make("p", { class: "quiet" }, km >= 0.1 ? km.toFixed(1) + " km ridden together" + (BOARDS.includes(gear.kind) && km >= 3 ? ". The scratches prove it." : ".") : "Fresh, no kilometres yet."),
    gear.kind !== "shoes" && feelRow,
    gear.kind === "bike" ? [dial("tyre", "Tyres", 18, 130, (mm) => mm + " mm wide"), tick("air", "Tyres with air (not solid rubber)"), tick("suspension", "Suspension")]
      : gear.kind !== "shoes" && [dial("wheel", "Wheels", 45, Math.max(110, gear.wheel), (mm) => mm + " mm"),
        dial("hardness", "Hardness", 60, 104, (a) => (a < 82 ? "Soft, " : a < 94 ? "Medium, " : "Hard, ") + a + "A")],
    gear.kind !== "shoes" && make("p", { class: "quiet" }, factor ? "Corrected by your rides on " + factor.streets + " known street" + (factor.streets === 1 ? "" : "s") + "."
      : "How it feels is an assumption until you record rides with it."),
    make("div", { class: "swatches", role: "group", "aria-label": "Colour" }, Object.entries(COLOURS).map(([id, { label, main }]) =>
      choice("colour", id, look.colour === id, label, make("i", { style: "background:" + main })))),
    BOARDS.includes(gear.kind) && make("div", { class: "graphics", role: "group", "aria-label": "Graphic" }, Object.entries(GRAPHICS).map(([id, { label }]) =>
      choice("graphic", id, look.graphic === id, label, label))),
    app.gears.length > 1 && make("button", { class: "link", onclick: () => app.removeGear(gear) }, "Take it off the wall"),
  ];
}

export function showGarage(element, app) {
  const open = [...element.querySelectorAll("details[data-part][open]")].map((one) => one.dataset.part);
  const mine = app.gear();
  const bench = make("div", { class: "bench" });
  const rack = make("div", { class: "rack" });
  const hang = (gear) => make("button", { "aria-pressed": String(gear === mine), "aria-label": "Ride " + gear.name, onclick: () => { app.pick(gear); showGarage(element, app); } },
    wallView(gear, kilometres(app, gear)), make("b", {}, gear.name));
  fill(rack, app.gears.map(hang), make("button", { class: "add", onclick: () => {
    fill(bench, make("h2", {}, "What's new?"), kindPicker((kind) => app.addGear(kind).then(() => { showGarage(element, app); element.scrollTop = 0; })));
    bench.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } }, make("span", {}, "+"), make("b", {}, "Add")));
  fill(bench, workbench(app, mine, () => rack.querySelector("[aria-pressed='true'] svg").replaceWith(wallView(mine, kilometres(app, mine)))));

  const file = make("input", { type: "file", accept: ".json,.txt,application/json,text/plain", hidden: true, onchange: async (event) => {
    try {
      const shared = await readShared(event.target.files[0]);
      if (shared) return app.openShared(shared);
      const count = await store.importAll(event.target.files[0]);
      say(count + " things added. Reloading…");
      setTimeout(() => location.reload(), 900);
    } catch (error) { say("Nothing more was added: " + error.message, 8); }
  } });
  const part = (id, title, ...inside) => make("details", { "data-part": id, open: open.includes(id) }, make("summary", {}, title), ...inside);
  const wishes = make("div");
  showWishes(wishes, app);
  const again = () => showGarage(element, app);
  const rides = [...app.rides].sort((a, b) => b.started - a.started);
  fill(element,
    make("header", {}, make("h1", {}, "Garage"), make("button", { class: "round", "aria-label": "Close", onclick: () => app.closeSheet() }, SIGNS.close())),
    rack, bench,
    part("wishes", { skate: "How you like to skate", walk: "How you like to walk", bike: "How you like to cycle" }[app.mode], wishes),
    part("routes", "Saved routes (" + app.routes.length + ")",
      app.routes.length ? app.routes.map((route) => make("div", { class: "item" },
        make("button", { class: "link", onclick: () => app.openRoute(route) }, route.from.name + " to " + route.to.name + " (" + distance(route.metres) + ")"),
        make("button", { class: "link", onclick: () => app.removeItem("routes", route).then(again) }, "Delete"))) : make("p", { class: "quiet" }, "Tap the heart on a route to keep it here.")),
    part("rides", "Your rides (" + rides.length + ")",
      rides.length ? rides.map((ride) => make("div", { class: "item" },
        make("button", { class: "link", onclick: () => app.showRide(ride) }, date(ride.started) + ", " + distance(rideMetres(ride))),
        make("button", { class: "link", onclick: () => app.removeItem("rides", ride).then(again) }, "Delete"))) : make("p", { class: "quiet" }, "Every ride you record teaches the app how rough your streets are.")),
    make("button", { class: "tell", onclick: () => app.openIdeas() }, SIGNS.bulb(), "Tell the maker what to improve"),
    part("data", "Your data",
      make("p", {}, "Your rides, routes, notes and gear are only on this device. The app sends nothing anywhere. If you clear this browser's data it is gone, so keep a copy."),
      make("div", { class: "row" }, make("button", { onclick: async () => {
        const link = make("a", { href: URL.createObjectURL(await store.exportAll()), download: "skatemap-my-data.json" });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      } }, "Save a copy"), make("button", { onclick: () => file.click() }, "Open a file"), file),
      make("p", { class: "quiet" }, "A copy shows exactly where you have been, also where you live. Think before you give it to somebody."),
      make("p", { class: "quiet" }, app.marks.length ? "You marked " + app.marks.length + " street" + (app.marks.length === 1 ? "" : "s") + ". Tap a street on the map to change one." : "Tap a street on the map to mark it as one you love or avoid."),
      make("p", { class: "quiet" }, "The map of " + app.info.name + " was made on " + date(app.info.made) + ": " + app.megabytes.toFixed(0) + " MB, kept on this device. It comes from:"),
      make("ul", { class: "quiet" }, app.info.sources.map((source) => make("li", {},
        make("a", { href: source.page, target: "_blank", rel: "noopener noreferrer" }, source.owner), ", " + source.licence)))));
  // Only the rack moves sideways; scrollIntoView would move the page too.
  const chosen = rack.querySelector("[aria-pressed='true']");
  if (chosen) rack.scrollLeft = chosen.offsetLeft - (rack.clientWidth - chosen.offsetWidth) / 2;
}

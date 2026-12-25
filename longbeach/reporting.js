// A report is about one spot, a ride is a recording. The phone app already has reports; this uses its own file, so both keep the same list.
// Everything stays in this browser until you share it. Nothing goes to a city or a server.
import * as reports from "./app/js/guide/reports.js";
import * as known from "./app/js/guide/spots.js";
import * as phone from "./app/js/guide/city.js";
import * as store from "./app/js/store.js";
import { CITY, index, toMap, toEarth, inside, lines, circle } from "./world.js";

export const ICON = "M6 21V4h13l-3.500 4.500L19 13H6", COLOUR = "#0d0f14";
export const mine = () => reports.list.map((one) => { const [x, z] = toMap(...one.at); return { x, z, report: one, name: reports.name(one) }; }).filter((one) => inside(one.x, one.z));
let ui = null, back = 0; const WAIT = 15000;
export function setup(given) {
  ui = given; const { h, PAGES } = ui; phone.extra.drawn = () => ui.changed();
  const item = (one) => h("button", { class: "item", onclick: () => ui.show(one) }, h("b", {}, one.name), h("em", {}, reports.when(one.report)), h("small", {}, reports.isBare(one.report) ? one.report.place + ", nothing told yet" : one.report.place));
  const stays = () => h("p", { class: "soft" }, "Reports stay in this browser until you share them yourself. Nothing is sent to the city or to a server.");

  // First where, then what.
  PAGES.newreport = () => [h("div", {}, h("h1", {}, "Report one spot"), h("p", { class: "soft" }, "Loose bricks, glass, a hole, a great spot. For a whole ride, use Record.")),
    h("section", {}, h("h2", {}, "Where is it?"), h("div", { class: "row" }, h("button", { class: "main", onclick: whereIAm }, "Where I am")), h("p", { class: "tap" }, "Or tap the spot on the map.")), mine().length ? h("button", { class: "chip in", onclick: () => ui.open({ kind: "reports" }) }, "Your reports (" + mine().length + ")") : null, stays()];
  PAGES.report = ({ id }) => {
    const one = reports.list.find((each) => each.id === id); if (!one) return [h("p", {}, "This report is not there any more.")]; const [x, z] = toMap(...one.at); lines("ring", circle(x, z, 6), COLOUR, 2); const riding = ui.riding();
    return [h("div", {}, h("h1", {}, reports.name(one)), h("p", { class: "soft" }, one.place + ", " + reports.when(one) + (one.late > 10 ? ". There was no GPS for " + one.late + " seconds, so the place can be off" : "") + ". Saved, add as much as you like.")), ...reports.form(one, () => ui.render()),
      h("div", { class: "row" }, h("button", { class: "main", onclick: () => leave() }, riding ? "Back to your ride" : "Done"), h("button", { class: "quiet", onclick: () => reports.remove(one).then(() => { ui.say("Taken away."); leave(); }).catch(store.trouble.tell) }, "Remove")), riding ? null : h("button", { class: "chip in", onclick: () => ui.open({ kind: "reports" }) }, "All your reports"), stays()];
  };
  PAGES.reports = () => {
    const here = mine().reverse(), away = reports.list.length - here.length, share = h("div", { class: "row wrap" });
    if (reports.list.length) reports.pack().then((parcels) => share.replaceChildren(...parcels.map((files, n) => h("button", { class: "quiet", onclick: () => reports.send(files).catch((error) => ui.say("Sharing did not work: " + error.message)) }, parcels.length > 1 ? "Share part " + (n + 1) + " of " + parcels.length : "Share them")))).catch(store.trouble.tell);
    return [h("h1", {}, "Your reports"), here.length ? h("div", {}, here.map(item)) : h("p", {}, "None in " + index.name + " yet."), h("button", { class: "main", onclick: () => ui.open({ kind: "newreport" }) }, "Report one spot"), reports.list.length ? share : null, away ? h("p", { class: "soft" }, away + (away === 1 ? " more is" : " more are") + " in another city. Sharing takes all of them.") : null, stays()];
  };
}
const leave = () => { clearTimeout(back); ui.riding() ? ui.open(null) : ui.goBack(); };
export function at(x, z, more = {}) { const spot = toEarth(x, z), one = reports.create({ at: spot.map((v) => Math.round(v * 1e6) / 1e6), place: more.place ?? known.nameNear(spot), ...more }); ui.open({ kind: "report", id: one.id }, true); return one; }
function whereIAm() {
  if (!navigator.geolocation) return ui.say("This browser cannot tell where you are. Tap the spot on the map."); ui.say("Looking for where you are…");
  navigator.geolocation.getCurrentPosition(({ coords }) => { const [x, z] = toMap(coords.longitude, coords.latitude); if (!inside(x, z)) return ui.say("You are not in " + index.name + " now. Tap the spot on the map."); ui.quiet(); ui.fly({ x, z, far: 220 }); at(x, z, { accuracy: Math.round(coords.accuracy) }); }, () => ui.say("Could not find where you are. Tap the spot on the map."), { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
}
// While you ride one tap is enough. Leave it alone and your ride comes back by itself.
export function whileRiding(ride, quiet) {
  const last = ride.points.at(-1); if (!last) return ui.say("Still waiting for GPS, so I don’t know where this is yet."); const [x, z] = toMap(last.lng, last.lat);
  at(x, z, { ride: ride.id, accuracy: Math.round(last.accuracy), late: Math.round(quiet) }); ui.say("Flag saved. That is enough, or say what you see."); wait();
}
const wait = () => { clearTimeout(back); back = setTimeout(() => { if (ui.riding() && ui.page()?.kind === "report") ui.open(null); }, WAIT); };
export const touched = () => { if (ui?.riding() && ui.page()?.kind === "report") { clearTimeout(back); back = setTimeout(() => { if (ui.riding()) ui.open(null); }, 90000); } };
export const ofRide = (id) => reports.list.filter((one) => one.ride === id);

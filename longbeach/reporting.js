// Add: "What did you spot?". A photo first, then what it is about, then what you want to say. What you add belongs to a thing on the map, not to a loose dot:
// for a known thing the next page is the one that fixes it (fixing.js), for something new it is a spot of your own, a problem, something missing or a note.
// The last three are reports (atlas-reports.js). Everything stays in this browser until you share it. Nothing goes to a city or a server.
import * as reports from "./app/js/guide/reports.js";
import * as known from "./app/js/guide/spots.js";
import * as phone from "./app/js/guide/city.js";
import * as store from "./app/js/store.js";
import * as shots from "./shots.js";
import * as fixing from "./fixing.js";
import { CITY, index, toMap, toEarth, inside, lines, circle } from "./world.js";

export { reports };
export const ICON = "M12 4.500v15M4.500 12h15", COLOUR = "#0d0f14";
export const mine = () => reports.list.map((one) => { const [x, z] = toMap(...one.at); return { x, z, report: one, name: reports.name(one) }; }).filter((one) => inside(one.x, one.z));
const five = (p) => p.map((v) => Math.round(v * 1e6) / 1e6), WAIT = 15000; let ui = null, back = 0;
export function setup(given) {
  ui = given; const { h, PAGES } = ui; reports.setup(ui); phone.extra.drawn = () => ui.changed();
  const item = (one) => h("button", { class: "item", onclick: () => ui.show(one) }, h("b", {}, one.name), h("em", {}, reports.when(one.report)), h("small", {}, (one.report.thing?.name ?? one.report.place) + (reports.isBare(one.report) ? ", nothing told yet" : "")));
  const stays = () => h("p", { class: "soft" }, "This stays in this browser until you share it yourself. Nothing is sent to the city or to a server.");
  const big = (name, small, act) => h("button", { class: "item", onclick: act }, h("b", {}, name), h("small", {}, small));

  PAGES.newreport = () => { const from = shots.takenAt(), n = shots.drafts().length;
    if (ui.page()?.event) return [h("h1", {}, "Where is the event?"), h("p", { class: "tap" }, "Tap it on the map."), h("button", { class: "main", onclick: whereIAm }, "Where I am"), h("p", { class: "soft" }, "Not at somebody’s home.")];
    return [h("h1", {}, "What did you spot?"), shots.row({ label: "Take or choose a photo", big: true }), n ? null : h("p", { class: "soft" }, "You can also add something without a photo."),
      h("section", {}, h("h2", {}, "Where is it?"), h("p", { class: "tap" }, "Tap it on the map."), h("div", { class: "row" }, h("button", { class: "main", onclick: whereIAm }, "Where I am"), from && inside(from.x, from.z) ? h("button", { class: "quiet", onclick: () => { ui.fly({ ...from, far: 160 }); about(from.x, from.z); } }, "Where the photo was taken") : null)),
      h("button", { class: "chip in", onclick: () => ui.open({ kind: "newreport", event: true }) }, "Add an event"), mine().length ? h("button", { class: "chip in", onclick: () => ui.open({ kind: "reports" }) }, "What you told (" + mine().length + ")") : null, ui.questions(), ui.feedback(), stays()]; };

  // What lies there, the closest first, and what you tapped on top. It lights up while you point at it.
  PAGES.about = (page) => {
    const { x, z } = page, one = page.report ? reports.list.find((each) => each.id === page.report) : null, rows = fixing.nearby(x, z, page.first), box = h("div", {}); lines("fix-was", circle(x, z, 3), COLOUR, 1.5);
    const choose = (row) => { if (one) { one.thing = { to: row.to, name: row.name }; reports.save(one); return ui.goBack(); } if (row.see) ui.fly(row.see); shots.give(row.ref).then(() => ui.open({ ...row.to, added: true })).catch(store.trouble.tell); };
    box.append(...rows.map((row, k) => { const name = h("b", {}, row.name), button = h("button", { class: "item", onclick: () => choose(row), onpointerenter: row.light, onfocus: row.light }, name, h("em", {}, k ? ui.distance(row.d) : ""), h("small", {}, row.small)); row.called?.then((text) => { if (text) { row.name = text; name.textContent = text; row.to.called = text; } }); return button; })); if (rows.length) rows[0].light(); else lines("ring", null);
    return [h("div", {}, h("h1", {}, "What is this about?"), h("p", { class: "soft" }, rows.length ? "The first one is lit up on the map. Is it something else? Tap that on the map, or here." : "The map has nothing here.")), shots.drafts().length && !one ? shots.row({ label: "Add a photo" }) : null, one ? null : h("button", { class: "quiet", onclick: () => ui.open({ kind: "new", x, z }) }, "Something new, not on the map"), box];
  };
  PAGES.new = ({ x, z }) => { lines("ring", circle(x, z, 4), COLOUR, 2); const tell = (sort) => () => tellAt(x, z, { sort });
    return [h("div", {}, h("h1", {}, "What do you want to add?"), h("p", { class: "soft" }, fixing.whereIs(x, z))), h("div", {}, big("A skate spot", "It is on your map at once", () => ui.open({ kind: "newspot", x, z })), big("A problem", "Loose bricks, glass, a hole, something blocked", tell("problem")), big("Something is missing", "It is there, but not on the map", tell("missing")), big("An event", "Something that happens here, on a day", () => ui.open({ kind: "newevent", x, z })), big("A note", "Anything else, in your own words", tell("note")))]; };
  PAGES.newspot = (page) => { const { x, z } = page, chip = (what) => h("button", { class: "chip", "aria-pressed": String(page.what === what), onclick: () => { page.what = page.what === what ? null : what; ui.render(); } }, what), name = h("input", { class: "text", maxlength: 80, placeholder: known.nameNear(toEarth(x, z)), "aria-label": "Its name", oninput: () => { page.name = name.value; } }), note = h("textarea", { maxlength: 600, placeholder: "Anything to add? Your own words are fine.", "aria-label": "Your own words", oninput: () => { page.note = note.value; } }); name.value = page.name ?? ""; note.value = page.note ?? ""; lines("ring", circle(x, z, 4), "#ff1f6b", 2.5);
    return [h("div", {}, h("h1", {}, "A new spot"), h("p", { class: "soft" }, fixing.whereIs(x, z))), shots.row({ label: "Add a photo" }), h("section", {}, h("h2", {}, "What is it?"), h("div", { class: "chips" }, known.OWN.map(chip))), h("section", {}, h("h2", {}, "Its name, if it has one"), name), note, h("label", { class: "tick" }, h("input", { type: "checkbox", checked: page.secret, onchange: (e) => { page.secret = e.target.checked; } }), "Keep this secret, also when I share"),
      h("button", { class: "main", onclick: () => { const spot = known.addOwn({ at: five(toEarth(x, z)), what: page.what ?? "Something else", name: page.name?.trim(), note: page.note?.trim(), secret: page.secret }); shots.give(spot.id).then(() => { ui.spotAdded(spot); ui.open({ kind: "spot", id: spot.id }, true); ui.say("It is on your map now. Only you see it."); }).catch(store.trouble.tell); } }, "Save"), stays()]; };

  PAGES.report = ({ id }) => {
    const one = reports.list.find((each) => each.id === id); if (!one) return [h("p", {}, "This is not there any more.")]; const [x, z] = toMap(...one.at); lines("ring", circle(x, z, 6), COLOUR, 2); const riding = ui.riding();
    return [h("div", {}, h("h1", {}, reports.name(one)), h("p", { class: "soft" }, one.place + ", " + reports.when(one) + (one.late > 10 ? ". There was no GPS for " + one.late + " seconds, so the place can be off" : "") + ". Saved, add as much as you like.")), one.thing ? h("p", {}, "It is about ", h("button", { class: "link", onclick: () => ui.open(one.thing.to) }, one.thing.name), ".") : null, ...reports.form(one, ui.render),
      riding || one.what === "missing" ? null : h("button", { class: "chip in", onclick: () => ui.open({ kind: "about", x, z, report: one.id }) }, one.thing ? "It is about something else" : "What is it about?"),
      h("div", { class: "row" }, h("button", { class: "main", onclick: () => leave() }, riding ? "Back to your journey" : "Done"), h("button", { class: "quiet", onclick: () => reports.remove(one).then(() => { ui.say("Taken away."); leave(); }).catch(store.trouble.tell) }, "Remove")), riding ? null : h("button", { class: "chip in", onclick: () => ui.open({ kind: "reports" }) }, "All you told"), stays()];
  };
  PAGES.reports = () => {
    const here = mine().reverse(), away = reports.list.length - here.length;
    return [h("h1", {}, "What you told"), here.length ? h("div", {}, here.map(item)) : h("p", {}, "Nothing in " + index.name + " yet."), h("div", { class: "row wrap" }, h("button", { class: "main", onclick: () => ui.open({ kind: "newreport" }) }, "Add"), reports.list.length ? h("button", { class: "quiet", onclick: () => ui.open({ kind: "share" }) }, "Share") : null), away ? h("p", { class: "soft" }, away + (away === 1 ? " more is" : " more are") + " in another city.") : null, stays()];
  };
}
const leave = () => { clearTimeout(back); ui.riding() ? ui.open(null) : ui.goBack(); };
// first: the page of what you tapped, so that it is on top of the list.
export const about = (x, z, first = null) => ui.page()?.kind === "newreport" && ui.page().event ? ui.open({ kind: "newevent", x, z }) : ui.open({ kind: "about", x, z, ...(first ? { first } : {}) }, ui.page()?.kind === "about");
function create(x, z, more) { const spot = toEarth(x, z), one = reports.create({ at: five(spot), place: more.place ?? known.nameNear(spot), ...more }); ui.open({ kind: "report", id: one.id }, true); return one; }
export const tellAt = (x, z, more = {}) => { const one = create(x, z, more); return shots.give(reports.refOf(one)).then(ui.render).catch(store.trouble.tell); };
function whereIAm() {
  if (!navigator.geolocation) return ui.say("This browser cannot tell where you are. Tap the spot on the map."); ui.say("Looking for where you are…");
  navigator.geolocation.getCurrentPosition(({ coords }) => { const [x, z] = toMap(coords.longitude, coords.latitude); if (!inside(x, z)) return ui.say("You are not in " + index.name + " now. Tap the spot on the map."); ui.quiet(); ui.fly({ x, z, far: 160 }); about(x, z); }, () => ui.say("Could not find where you are. Tap the spot on the map."), { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
}
// While you ride one tap is enough. Leave it alone and your ride comes back by itself.
export function whileRiding(ride, quiet) {
  const last = ride.points.at(-1); if (!last) return ui.say("Still waiting for GPS, so I don’t know where this is yet."); const [x, z] = toMap(last.lng, last.lat);
  create(x, z, { ride: ride.id, accuracy: Math.round(last.accuracy), late: Math.round(quiet) }); ui.say("Saved. That is enough, or say what you see."); wait();
}
const wait = () => { clearTimeout(back); back = setTimeout(() => { if (ui.riding() && ui.page()?.kind === "report") ui.open(null); }, WAIT); };
export const touched = () => { if (ui?.riding() && ui.page()?.kind === "report") { clearTimeout(back); back = setTimeout(() => { if (ui.riding()) ui.open(null); }, 90000); } };
export const ofRide = (id) => reports.list.filter((one) => one.ride === id);

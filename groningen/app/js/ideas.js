// Notes for the maker of the app, and sharing them, with or without your rides. The app has no
// server: it makes one file, and you choose in your phone's own share menu who gets it.

import * as store from "./store.js";
import { SIGNS } from "./drawings.js";
import { metresBetween } from "./network.js";
import { fill, make, say } from "./page.js";
import { distance } from "./routes.js";

const HIDDEN = 200;            // metres around every start and end that are left out of shared rides
const FORMAT = "skatemap-shared";
const KINDS = { idea: ["Idea", SIGNS.bulb], problem: ["Problem", SIGNS.alert], love: ["Love it", SIGNS.heart] };

const at = (point) => [point.lng, point.lat];
const lengthOf = (points) => points.slice(1).reduce((sum, point, k) => {
  const metres = metresBetween(at(points[k]), at(point));
  return sum + (metres > 100 ? 0 : metres);      // a gap where something was left out is not a ride
}, 0);

// Your rides without the places where any of them began or ended, without names and clock times.
export function ridesToShare(rides, gears) {
  const ends = rides.filter((ride) => ride.points.length).flatMap((ride) => [at(ride.points[0]), at(ride.points.at(-1))]);
  return rides.map((ride) => {
    const kept = ride.points.filter((point) => ends.every((end) => metresBetween(end, at(point)) > HIDDEN));
    const { id, name, colour, graphic, ...specs } = gears.find((one) => one.id === ride.gear) ?? {};
    return { id: ride.id, mode: ride.mode, carried: ride.carried, stance: ride.stance ?? null, riding: ride.riding ?? null, gear: specs,
      points: kept.map(({ lng, lat, time, accuracy, speed, altitude = null, altitudeAccuracy = null, shake }) =>
        ({ lng, lat, time: time - kept[0].time, accuracy, speed, altitude, altitudeAccuracy, shake })) };
  }).filter((ride) => ride.points.length > 1);
}

// Some phones refuse to share .json, so it is a text file with JSON in it.
export async function share(content, name = "skatemap-notes.txt") {
  const file = new File([JSON.stringify({ format: FORMAT, version: 1, phone: navigator.userAgent, ...content })], name, { type: "text/plain" });
  if (navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file], title: "skatemap" }); } catch (error) {
      if (error.name === "AbortError") return;   // you closed the share menu
    }
  }
  const link = make("a", { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  say("Saved as " + file.name + " in your downloads. Send that file to the maker.", 9);
}

const line = (idea, ...more) => make("div", { class: "idea" }, (KINDS[idea.kind] ?? KINDS.idea)[1](), make("p", {}, String(idea.text)), ...more);

// ride: the ride you just made, when the note is about that one.
export function showIdeas(element, app, ride = null) {
  const again = () => showIdeas(element, app, ride);
  const text = make("textarea", { rows: 4, maxlength: 2000, "aria-label": "Your note", placeholder: "What would make it better? What went wrong? What was fun?" });
  text.value = app.draft?.text ?? "";
  let kind = app.draft?.kind ?? "idea";
  const remember = () => { app.draft = { text: text.value, kind }; };
  text.oninput = remember;
  const kinds = make("div", { class: "row", role: "group", "aria-label": "What kind of note?" }, Object.entries(KINDS).map(([id, [label, sign]]) =>
    make("button", { class: "kind", "aria-pressed": String(id === kind), onclick: (event) => {
      kind = id;
      for (const one of kinds.children) one.setAttribute("aria-pressed", String(one === event.currentTarget));
      remember();
    } }, sign(), label)));
  const keep = async () => {
    if (!text.value.trim()) return false;
    const idea = { id: crypto.randomUUID(), added: Date.now(), kind, text: text.value.trim(), mode: app.mode, ride: ride?.id ?? null };
    await store.save("ideas", idea);
    app.ideas.push(idea);
    app.draft = null;
    return true;
  };
  const failed = (error) => say("Something went wrong: " + error.message, 8);
  // What is still in the box goes along. Sharing itself starts at once: phones only allow it right after a tap.
  const send = (rides) => {
    const typed = text.value.trim();
    const ideas = typed ? [...app.ideas, { added: Date.now(), kind, text: typed, mode: app.mode, ride: ride?.id ?? null }] : app.ideas;
    const sharing = share({ ideas, ...(rides && { rides }) });
    keep().then((kept) => kept && !element.hidden && again()).catch(failed);
    sharing.catch(failed);
  };
  const rides = ridesToShare(app.rides, app.gears), metres = rides.reduce((sum, one) => sum + lengthOf(one.points), 0);
  const some = app.ideas.length > 0;
  fill(element,
    make("header", {}, make("h1", {}, "Tell the maker"), make("button", { class: "round", "aria-label": "Close", onclick: () => app.closeSheet() }, SIGNS.close())),
    kinds, text,
    make("button", { onclick: () => keep().then((kept) => { if (kept) { again(); say("Kept. Share it whenever you like.", 4); } }).catch(failed) }, "Keep for later"),
    some && make("div", { class: "ideas" }, [...app.ideas].reverse().map((idea) => line(idea,
      make("button", { class: "round", "aria-label": "Delete this note", onclick: async () => {
        await store.remove("ideas", idea.id);
        app.ideas = app.ideas.filter((one) => one !== idea);
        again();
      } }, SIGNS.close())))),
    make("h3", {}, "Share"),
    make("p", { class: "quiet" }, "You choose who gets it. Nothing is sent by itself. The kind of phone you have goes along, because phones feel the street differently."),
    rides.length > 0 && [make("button", { class: "main wide", onclick: () => send(rides) }, "Share notes and rides"),
      make("p", { class: "quiet" }, rides.length + (rides.length === 1 ? " ride, " : " rides, ") + distance(metres) + ". It shows the streets you rode. Everything within " + HIDDEN
        + " m of where your rides start and end is left out, so your front door is not in it, but your part of town can be.")],
    make("button", { class: rides.length ? "wide" : "main wide", onclick: () => {
      if (!some && !text.value.trim()) { text.focus(); return say("Write something first.", 3); }
      send(null);
    } }, rides.length ? "Share only the notes" : "Share the notes"),
    !rides.length && app.rides.length > 0 && make("p", { class: "quiet" }, "Your rides are too short to share: the first and last " + HIDDEN + " m are always left out."));
}

// ---------------------------------------------------------------- reading what somebody shared

// The shared content of a file, or null when it is another kind of file.
export async function readShared(file) {
  let content;
  try { content = JSON.parse(await file.text()); } catch { return null; }
  if (content?.format !== FORMAT) return null;
  const list = (value) => (Array.isArray(value) ? value : []);
  return { phone: String(content.phone ?? "Unknown phone"), ideas: list(content.ideas).filter((idea) => idea?.text),
    rides: list(content.rides).map((ride) => ({ ...ride, points: list(ride?.points).filter((point) => Number.isFinite(point?.lng) && Number.isFinite(point?.lat)) }))
      .filter((ride) => ride.points.length > 1),
    reports: list(content.reports).filter((one) => Array.isArray(one?.at) && one.at.length === 2 && one.at.every(Number.isFinite)) };
}

export function showShared(element, app, { phone, ideas, rides, reports }) {
  fill(element,
    make("header", {}, make("h1", {}, "Shared with you"), make("button", { class: "round", "aria-label": "Close", onclick: () => app.closeSheet() }, SIGNS.close())),
    ideas.length ? make("div", { class: "ideas" }, ideas.map((idea) => line(idea))) : !reports.length && make("p", {}, "No notes, only rides."),
    reports.length > 0 && make("p", {}, reports.length + (reports.length === 1 ? " report" : " reports") + " about the street. Open this file in the workshop to check " + (reports.length === 1 ? "it." : "them.")),
    rides.length > 0 && make("button", { class: "main wide", onclick: () => app.showTheirs(rides) }, "Show " + (rides.length === 1 ? "the ride" : rides.length + " rides") + " on the map"),
    make("p", { class: "quiet" }, "This is only to look at: nothing was added to your own rides or garage."),
    make("p", { class: "quiet" }, "Phone: " + phone));
}

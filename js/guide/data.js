// Everything that is yours: a copy of it in a file, your rides, and notes for the maker of the app.

import { gears, info, megabytes, offline, rides, learn } from "./city.js";
import { closeSheet, openSheet } from "./sheet.js";
import { readShared, showIdeas, showShared } from "../ideas.js";
import { make, say } from "../page.js";
import { credit } from "./live.js";
import { rideMetres } from "../ride.js";
import { distance } from "../routes.js";
import * as store from "../store.js";

const date = (when) => new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const failed = (error) => { console.error(error); say("That did not work: " + error.message, 10); };

export async function openNotes(mode, ride) {
  const about = { mode, gears, rides, ideas: await store.all("ideas"), closeSheet };
  openSheet((sheet) => showIdeas(sheet, about, ride));
}
async function saveCopy() {
  const link = make("a", { href: URL.createObjectURL(await store.exportAll()), download: "skatemap-my-data-" + new Date().toISOString().slice(0, 10) + ".json" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  store.keep("copied", Date.now());
}
async function openCopy(file, theirs) {
  const shared = await readShared(file);
  if (shared) return openSheet((sheet) => showShared(sheet, { closeSheet, showTheirs: theirs }, shared));
  const count = await store.importAll(file);
  say(count + " things added. Starting again…");
  setTimeout(() => location.reload(), 1200);
}

// again() draws the panel again; theirs(rides) shows somebody else's rides on the map; show(ride) shows one of yours.
export function dataPanel({ again, theirs, show, mode }) {
  const file = make("input", { type: "file", accept: ".json,.txt,application/json,text/plain", hidden: true, onchange: () => { if (file.files[0]) openCopy(file.files[0], theirs).catch(failed); } });
  const copied = store.read("copied", null);
  const remove = async (ride) => {
    if (!confirm("Delete this ride? What it said about your streets goes too.")) return;
    await store.remove("rides", ride.id); await store.removeMotion(ride.id);
    rides.splice(rides.indexOf(ride), 1); learn(); again();
  };
  return [make("h1", {}, "Your data"),
    make("p", {}, "Your rides, reports, answers, gear, spots and photos are only in this browser. If you clear it, they are gone, so keep a copy."),
    make("div", { class: "row grow" }, make("button", { class: "main", onclick: () => saveCopy().then(again).catch(failed) }, "Save a copy"), make("button", { onclick: () => file.click() }, "Open a copy"), file),
    make("small", {}, (copied ? "Last copy: " + date(copied) + ". " : "No copy saved yet. ") + "A copy shows exactly where you have been, also where you live. Opening one adds to what is here."),
    make("h2", {}, "Your rides"),
    rides.length ? make("div", { class: "known" }, [...rides].reverse().map((ride) => make("div", { class: "ride" }, make("button", { onclick: () => show(ride) }, date(ride.started) + ", " + distance(rideMetres(ride))), make("button", { "aria-label": "Delete the ride of " + date(ride.started), onclick: () => remove(ride).catch(failed) }, "×"))))
      : make("p", {}, "None yet. Every ride you record teaches the app how rough your streets are."),
    make("button", { onclick: () => openNotes(mode).catch(failed) }, "Tell the maker what to improve"),
    make("h2", {}, "The map"),
    make("small", {}, info.name + ", made on " + date(info.made) + ", " + megabytes.toFixed(0) + " MB. " + (offline.ready ? "All of it is on this device, so it works without internet." : "Still downloading; after that it works without internet.")),
    make("small", {}, "From ", info.sources.map((one, k) => [k ? ", " : "", make("a", { href: one.page, target: "_blank", rel: "noopener noreferrer" }, one.owner), " (" + one.licence + ")"])),
    make("small", {}, credit + " The site fetches those for everybody, so nobody hears where you are."),
    make("small", {}, make("a", { href: "old.html" }, "The first app is still here"), ".")];
}

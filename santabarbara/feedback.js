// Report a bug or improve the app. About the app itself; what is wrong in the city goes in a report (reporting.js).
// It stays in this browser. You see every word of it before you share it, and you decide with whom.
import * as store from "./app/js/store.js";

export const VERSION = "2026-12-26";      // make/publish.py puts the day of publishing here
const KINDS = { broken: ["Something is broken", "What did you do, and what happened?"], idea: ["I have an idea", "What would make it better for you?"] };
let list = []; const save = () => store.keep("atlas-feedback", list);
let ui = null;
// Exactly what goes along when you share it. Nothing else is in it.
const words = (one) => [KINDS[one.kind][0] + ", " + one.made, one.text || "(nothing written yet)", one.with.place ? "Place: " + one.city + ", " + one.place.join(", ") + " (the middle of the map, not where you were)" : null, one.with.view ? "View: " + one.view : null, one.with.version ? "Version: " + one.version : null].filter(Boolean).join("\n");

export function setup(given) {
  ui = given; list = structuredClone(store.read("atlas-feedback", [])); const { h, PAGES, open, render, say } = ui;
  const begin = (kind) => { const { place, view } = ui.now(), one = { id: crypto.randomUUID(), kind, text: "", made: new Date().toISOString().slice(0, 10), city: ui.city, place, view, version: VERSION, with: { place: false, view: true, version: true } }; list.push(one); open({ kind: "feedback", id: one.id }); };
  const stays = () => h("p", { class: "soft" }, "This stays in this browser until you share it yourself. The app has no address of its own yet to send it to.");
  PAGES.feedback = ({ id }) => {
    const one = list.find((each) => each.id === id); if (!one) return [h("p", {}, "This is not there any more.")];
    const shows = h("pre", { class: "exact" }, words(one)), tick = (key, label) => h("label", { class: "tick" }, h("input", { type: "checkbox", checked: one.with[key], onchange: (e) => { one.with[key] = e.target.checked; save(); shows.textContent = words(one); } }), label);
    return [h("h1", {}, KINDS[one.kind][0]), h("textarea", { maxlength: 1500, placeholder: KINDS[one.kind][1], "aria-label": KINDS[one.kind][1], oninput: (e) => { one.text = e.target.value; shows.textContent = words(one); }, onchange: save }, one.text),
      h("section", {}, h("h2", {}, "Also put in"), tick("place", "The place on the map"), tick("view", "How the map looked"), tick("version", "The version of the app")), h("section", {}, h("h2", {}, "This is all that is in it"), shows),
      h("div", { class: "row" }, h("button", { class: "main", onclick: () => { save(); share(words(one)); } }, navigator.share ? "Share" : "Copy the text"), h("button", { class: "quiet", onclick: () => { const at = list.indexOf(one); list.splice(at, 1); save(); ui.back(); say("Taken away.", ["Undo", () => { list.splice(at, 0, one); save(); render(); }]); } }, "Remove")),
      h("button", { class: "chip in", onclick: () => { if (!one.text.trim()) list.splice(list.indexOf(one), 1); save(); open({ kind: "menu" }); } }, "Done, keep it here"), stays()];
  };
  PAGES.feedbacks = () => [h("h1", {}, "What you wrote about the app"), list.length ? h("div", {}, [...list].reverse().map((one) => h("button", { class: "item", onclick: () => open({ kind: "feedback", id: one.id }) }, h("b", {}, one.text.trim().slice(0, 60) || KINDS[one.kind][0]), h("em", {}, one.made), h("small", {}, KINDS[one.kind][0])))) : h("p", {}, "Nothing yet."), stays()];
  part = () => { const kept = list.filter((one) => one.text.trim()).length; return h("section", { class: "better" }, h("h2", {}, "Report a bug or improve the app"), h("p", { class: "soft" }, "About this app. Is it about the street? Use Report at the top."), h("div", { class: "chips" }, Object.entries(KINDS).map(([kind, [name]]) => h("button", { class: "chip", onclick: () => begin(kind) }, name)), kept ? h("button", { class: "chip", onclick: () => open({ kind: "feedbacks" }) }, "What you wrote (" + kept + ")") : null)); };
}
export let part = () => null;
async function share(text) {
  try { if (navigator.share) await navigator.share({ title: "About the map app", text }); else { await navigator.clipboard.writeText(text); ui.say("Copied. Paste it in a message to whoever should read it."); } }
  catch (error) { if (error.name !== "AbortError") ui.say("Sharing did not work: " + error.message); }
}

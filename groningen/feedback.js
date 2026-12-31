// Report a bug or improve the app. About the app itself; what is wrong in the city goes in Add (reporting.js).
// It stays in this browser. You see every word of it before you share it, and you decide with whom.
import * as store from "./app/js/store.js";
import * as address from "./address.js";

export const VERSION = "2026-12-31";      // make/publish.py puts the day of publishing here
const KINDS = { broken: ["Something is broken", "What did you do, and what happened?"], idea: ["I have an idea", "What would make it better for you?"] };
let list = []; const save = () => store.keep("atlas-feedback", list);
let ui = null;
// Exactly what goes along when you share it. Nothing else is in it.
const words = (one) => [KINDS[one.kind][0] + ", " + one.made, one.text || "(nothing written yet)", one.with.place ? "Place: " + one.city + ", " + one.place.join(", ") + " (the middle of the map, not where you were)" : null, one.with.view ? "View: " + one.view : null, one.with.version ? "Version: " + one.version : null].filter(Boolean).join("\n");

export function setup(given) {
  ui = given; list = structuredClone(store.read("atlas-feedback", [])); const { h, PAGES, open, render, say } = ui;
  const begin = (kind) => { const { place, view } = ui.now(), one = { id: crypto.randomUUID(), kind, text: "", made: new Date().toISOString().slice(0, 10), city: ui.city, place, view, version: VERSION, with: { place: false, view: true, version: true } }; list.push(one); open({ kind: "feedback", id: one.id }); };
  const stays = () => h("p", { class: "soft" }, "This stays in this browser until you send it yourself.");
  PAGES.feedback = ({ id }) => {
    const one = list.find((each) => each.id === id); if (!one) return [h("p", {}, "This is not there any more.")];
    const shows = h("pre", { class: "exact" }, words(one)), tick = (key, label) => h("label", { class: "tick" }, h("input", { type: "checkbox", checked: one.with[key], onchange: (e) => { one.with[key] = e.target.checked; save(); shows.textContent = words(one); } }), label);
    return [h("h1", {}, KINDS[one.kind][0]), h("textarea", { maxlength: 1500, placeholder: KINDS[one.kind][1], "aria-label": KINDS[one.kind][1], oninput: (e) => { one.text = e.target.value; shows.textContent = words(one); }, onchange: save }, one.text),
      h("section", {}, h("h2", {}, "Also put in"), tick("place", "The place on the map"), tick("view", "How the map looked"), tick("version", "The version of the app")), h("section", {}, h("h2", {}, "This is all that is in it"), shows),
      address.part("Send it to us by email, at this address:"), h("div", { class: "row" }, h("button", { class: "main", onclick: () => { save(); mail(one); } }, "Open my email"), h("button", { class: "quiet", onclick: () => { save(); copy(words(one)); } }, "Copy the text"), h("button", { class: "quiet", onclick: () => { const at = list.indexOf(one); list.splice(at, 1); save(); ui.back(); say("Taken away.", ["Undo", () => { list.splice(at, 0, one); save(); render(); }]); } }, "Remove")),
      h("button", { class: "chip in", onclick: () => { if (!one.text.trim()) list.splice(list.indexOf(one), 1); save(); ui.back(); } }, "Done, keep it here"), stays()];
  };
  // The whole map is a beta, and the word on the map says so and opens this.
  PAGES.beta = () => [h("div", {}, h("h1", {}, "This is a beta"), h("p", { class: "soft" }, "Thank you for trying it.")), h("p", {}, "The whole map is new and still being made. Some things are missing, some are wrong and some may break. If you see something, we would love to hear it."), h("div", { class: "betas" }, h("button", { class: "main", onclick: () => begin("broken") }, "Something is broken"), h("button", { class: "main", onclick: () => begin("idea") }, "I have an idea")),
    h("section", {}, h("h2", {}, "Is it about the city?"), h("p", { class: "soft" }, "A street that is wrong, a spot that is missing, a nice photo: that goes in Add."), h("button", { class: "chip in", onclick: () => open({ kind: "newreport" }) }, "Add something about the city")), list.some((one) => one.text.trim()) ? h("button", { class: "chip in", onclick: () => open({ kind: "feedbacks" }) }, "What you wrote (" + list.filter((one) => one.text.trim()).length + ")") : null, h("p", { class: "soft" }, "It goes by email, and you press send yourself. The map sends nothing on its own. Version " + VERSION + ".")];
  PAGES.feedbacks = () => [h("h1", {}, "What you wrote about the app"), list.length ? h("div", {}, [...list].reverse().map((one) => h("button", { class: "item", onclick: () => open({ kind: "feedback", id: one.id }) }, h("b", {}, one.text.trim().slice(0, 60) || KINDS[one.kind][0]), h("em", {}, one.made), h("small", {}, KINDS[one.kind][0])))) : h("p", {}, "Nothing yet."), stays()];
  part = () => { const kept = list.filter((one) => one.text.trim()).length; return h("section", { class: "better" }, h("h2", {}, "Something about this app?"), h("p", { class: "soft" }, "About this app, not about the city."), h("div", { class: "chips" }, Object.entries(KINDS).map(([kind, [name]]) => h("button", { class: "chip", onclick: () => begin(kind) }, name)), kept ? h("button", { class: "chip", onclick: () => open({ kind: "feedbacks" }) }, "What you wrote (" + kept + ")") : null)); };
}
export let part = () => null;
// Your own email app opens, with the address and the text filled in. You still press send yourself.
function mail(one) { const link = document.createElement("a"); link.href = "mailto:" + address.ADDRESS + "?subject=" + encodeURIComponent("About the map: " + KINDS[one.kind][0].toLowerCase()) + "&body=" + encodeURIComponent(words(one)); link.click(); ui.say("Your email opens now. Does nothing happen? Then copy the text and the address."); }
async function copy(text) { try { await navigator.clipboard.writeText(text); ui.say("Copied. Paste it in an email to " + address.ADDRESS + "."); } catch { ui.say("Copying did not work. Select the text above instead."); } }

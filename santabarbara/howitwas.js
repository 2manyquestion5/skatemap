// How a journey was: Good, Okay or Bad, and your own words. Nobody has to answer, and the app asks it once.
// It is only kept, in this browser. It changes no routes, and it is in nothing that you share.
import * as store from "./app/js/store.js";

await store.ready();
const KEY = "atlas-how-it-was", all = store.read(KEY, {}), HOW = [["good", "Good"], ["okay", "Okay"], ["bad", "Bad"]];
export const of = (id) => all[id] ?? null, says = (id) => HOW.find(([one]) => one === all[id]?.how)?.[1] ?? null;
export const forget = (id) => { if (all[id]) { delete all[id]; store.keep(KEY, all); } };
function put(id, change) { const { how = null, words = "" } = { ...all[id], ...change }; if (how || words.trim()) all[id] = { how, words, date: new Date().toISOString().slice(0, 10) }; else delete all[id]; store.keep(KEY, all); }
// Every tap and every letter is kept at once, so just leaving is fine.
export function part(id, { h, render }) {
  const mine = all[id], box = h("textarea", { placeholder: "In your own words", "aria-label": "In your own words", maxlength: 1000, oninput: () => put(id, { words: box.value }) }); box.value = mine?.words ?? "";
  return h("section", { class: "howitwas" }, h("h2", {}, "How was it?"), h("div", { class: "chips", role: "group", "aria-label": "How was it?" }, HOW.map(([one, name]) => h("button", { class: "chip", "aria-pressed": String(mine?.how === one), onclick: () => { put(id, { how: mine?.how === one ? null : one }); render(); } }, name))), box);
}

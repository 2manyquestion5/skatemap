// Where your phone is while you ride. Kept per thing in the garage, because a phone on the bars of a bike shakes otherwise than one in your pocket.
// The words are shared with Groundwork (harvester/groundwork/edits.py). Nobody said anything means: not known, and it is saved like that.
import * as store from "./app/js/store.js";
import { BOARDS } from "./app/js/gear.js";
import * as you from "./app/js/guide/you.js";

const PANTS = { front: ["front left pocket", "front right pocket"], back: ["back left pocket", "back right pocket"] }, POCKETS = Object.values(PANTS).flat();
const upper = (s) => s[0].toUpperCase() + s.slice(1), WITH_BARS = ["bike", "scooter", "escooter"];
const elsewhere = (gear) => [["jacket", "Jacket"], ["bag", "Bag"], ["hand", "Hand"], ...(WITH_BARS.includes(gear.kind) ? [["on the bars", "Holder on the bars"]] : []), ...(gear.kind === "shoes" ? [] : [["on the board", BOARDS.includes(gear.kind) ? "On my board" : "On my ride"]])];
export const phoneOf = (gear) => gear.phone ?? null;
export const phoneSays = (gear) => (!gear.phone ? "" : POCKETS.includes(gear.phone) ? upper(gear.phone) : elsewhere(gear).find(([id]) => id === gear.phone)?.[1] ?? upper(gear.phone));
const legSays = (carried, stance) => (!POCKETS.includes(carried) || !stance ? "" : carried.includes("left") === (stance === "regular") ? "That is your front foot. It stays on the board, so it feels the street best." : "That is your push foot. It works, but your pushes shake along.");

let ui = null;
export function setup(given) {
  ui = given; const { h, PAGES } = ui;
  // Drawn the way you look down on yourself: your left is on the left, in front and at the back.
  const pants = (side) => { const box = h("div", { class: "drawn" }); box.innerHTML = '<svg viewBox="0 0 140 170" aria-hidden="true"><path d="M28 8H112L126 164H82L70 74L58 164H14Z" fill="#5877a8" stroke="#1d2129" stroke-width="4" stroke-linejoin="round"/><path d="M27 22H113" stroke="#1d2129" stroke-width="3"/>' + (side === "front" ? '<path d="M70 22V60M70 58Q82 54 82 24" fill="none" stroke="#1d2129" stroke-width="2.5"/>' : '<path d="M70 22V74" stroke="#1d2129" stroke-width="2.5"/>') + "</svg>"; return box; };
  PAGES.pocket = () => {
    const gear = you.gear(), stance = store.read("stance", null), set = (value) => { if (value === gear.phone) delete gear.phone; else gear.phone = value; you.saveGear(); ui.changed({ carried: gear.phone ?? null }); ui.render(); };
    const one = (value, label, more = {}) => h("button", { ...more, "aria-pressed": String(gear.phone === value), onclick: () => set(value) }, label);
    return [h("div", {}, h("h1", {}, "Where is your phone?"), h("p", { class: "soft" }, "While you are on " + gear.name + ". A street shakes a pocket otherwise than a holder, so this helps to learn from your journeys.")),
      h("div", { class: "pants" }, Object.entries(PANTS).map(([side, pockets]) => h("figure", {}, pants(side), pockets.map((pocket, k) => one(pocket, k ? "R" : "L", { class: k ? "right" : "left", "aria-label": upper(pocket) })), h("figcaption", {}, side === "front" ? "Front" : "Back")))),
      h("div", { class: "chips" }, elsewhere(gear).map(([value, label]) => one(value, label, { class: "chip" }))),
      BOARDS.includes(gear.kind) ? h("section", {}, h("h2", {}, "Which foot is in front?"), h("div", { class: "chips" }, [["regular", "Left (regular)"], ["goofy", "Right (goofy)"]].map(([value, label]) => h("button", { class: "chip", "aria-pressed": String(stance === value), onclick: () => { store.keep("stance", value); ui.changed({ stance: value }); ui.render(); } }, label))), h("p", { class: "soft" }, legSays(gear.phone, stance))) : null,
      gear.phone ? null : h("p", { class: "soft" }, "Not known yet. Then your journeys are saved with “not known”, and nothing is made up."), h("button", { class: "main", onclick: ui.done }, "Done")];
  };
}

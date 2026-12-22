// Where is your phone? A pocket on your front leg hangs still while you push, one on your push leg does not.

import { SIGNS } from "./drawings.js";
import { fill, make, svg } from "./page.js";

// The same words as in the workshop (harvester/workshop/edits.py).
const PANTS = { front: ["front left pocket", "front right pocket"], back: ["back left pocket", "back right pocket"] };
const ELSEWHERE = { jacket: "Jacket", bag: "Bag", hand: "Hand", "on the board": "On my ride" };
const POCKETS = Object.values(PANTS).flat();
export const isKnown = (carried) => POCKETS.includes(carried) || carried in ELSEWHERE;
export const isDark = (carried) => POCKETS.includes(carried) || ["pocket", "jacket", "bag"].includes(carried);
export const fromBefore = (carried) => (carried === "mounted" ? "on the board" : carried);
export const carryName = (carried) => (isKnown(carried) ? (ELSEWHERE[carried] ?? carried[0].toUpperCase() + carried.slice(1)) : "Which pocket?");

// Drawn the way you look down on yourself: your left is on the left, in front and at the back.
const pants = (side) => svg("svg", { viewBox: "0 0 140 170", "aria-hidden": "true" },
  svg("path", { d: "M28 8H112L126 164H82L70 74L58 164H14Z", fill: "#5877a8", stroke: "#1d2129", "stroke-width": 4, "stroke-linejoin": "round" }),
  svg("path", { d: "M27 22H113", stroke: "#1d2129", "stroke-width": 3 }),
  side === "front" ? svg("path", { d: "M70 22V60M70 58Q82 54 82 24", fill: "none", stroke: "#1d2129", "stroke-width": 2.5 }) : svg("path", { d: "M70 22V74", stroke: "#1d2129", "stroke-width": 2.5 }));

const says = (carried, stance) => {
  if (!POCKETS.includes(carried) || !stance) return "";
  const front = carried.includes("left") === (stance === "regular");
  return front ? "That is your front foot. It stays on the board, so it feels the street best."
    : "That is your push foot. It works, but your pushes shake along.";
};

export function showCarry(element, { carried, stance, board, set, close }) {
  const again = (change) => { set(change); showCarry(element, { carried, stance, board, set, close, ...change }); };
  const one = (value, label, extra = {}) => make("button", { ...extra, "aria-pressed": String(value === carried), onclick: () => again({ carried: value }) }, label);
  const foot = (value, label, name) => make("button", { "aria-pressed": String(value === stance), onclick: () => again({ stance: value }) }, label, " ", make("small", {}, name));
  fill(element,
    make("header", {}, make("h1", {}, "Where is your phone?"), make("button", { class: "round", "aria-label": "Close", onclick: close }, SIGNS.close())),
    make("div", { class: "pants" }, Object.entries(PANTS).map(([side, pockets]) => make("figure", { class: side }, pants(side),
      pockets.map((pocket, k) => one(pocket, k ? "R" : "L", { class: k ? "right" : "left", "aria-label": pocket })), make("figcaption", {}, side === "front" ? "Front" : "Back")))),
    make("div", { class: "row elsewhere" }, Object.entries(ELSEWHERE).map(([value, label]) => one(value, label))),
    board && [make("h3", {}, "Which foot is in front?"), make("div", { class: "row feet" }, foot("regular", "Left", "regular"), foot("goofy", "Right", "goofy")),
      make("p", { class: "quiet says" }, says(carried, stance))],
    make("button", { class: "main wide", onclick: close }, "Done"));
}

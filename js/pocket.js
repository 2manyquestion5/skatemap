// The phone in your pocket: a black screen that does nothing when your leg touches it. The screen has
// to stay on, or the phone stops recording; black costs the least battery.

import { $, fill, make } from "./page.js";

const HOLD = 900;        // milliseconds
let timer = null, whenOpened = () => {};

export const inPocket = () => !$("pocket").hidden;

export function toPocket(opened) {
  if (inPocket()) return;
  whenOpened = opened;
  fill($("pocket"), make("b", { id: "pocket-clock" }), make("span", { id: "pocket-says" }), make("span", { class: "hold" }, "Hold to open"));
  $("pocket").hidden = false;
  document.body.classList.add("in-pocket");
  $("pocket").focus();
  // Full screen also keeps the phone's own bars away from your leg. Only allowed after a tap, and not on every phone.
  document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
}

export function outOfPocket() {
  if (!inPocket()) return;
  letGo();
  $("pocket").hidden = true;
  document.body.classList.remove("in-pocket");
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  whenOpened();
}

export function pocketSays(clock, text) {
  if (!inPocket()) return;
  $("pocket-clock").textContent = clock;
  $("pocket-says").textContent = text;
}

function letGo() {
  clearTimeout(timer);
  timer = null;
  $("pocket").classList.remove("holding");
}
function hold() {
  if (timer) return;
  $("pocket").classList.add("holding");
  timer = setTimeout(outOfPocket, HOLD);
}

export function connectPocket() {
  const cover = $("pocket");
  cover.onpointerdown = hold;
  cover.onpointerup = cover.onpointercancel = cover.onpointerleave = cover.onblur = letGo;
  cover.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); hold(); } };
  cover.onkeyup = letGo;
  cover.oncontextmenu = (event) => event.preventDefault();
}

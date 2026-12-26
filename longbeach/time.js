// The clock in the search bar, and the low panel under it: the time, the date and the year. One line of text, and what you tap opens.
import { onFrame, uniforms, redraw } from "./engine.js";
import * as clock from "./clock.js";
import * as W from "./world.js";
import { makeSun } from "./sun.js";

const { index } = W, $ = (id) => document.getElementById(id), DAY = 24;      // seconds that a whole day takes when it plays
let ui = null, open = null, playing = null, years = null, month = null, soon = 0, dayWas = "", settledAt = 0; const { clockSays } = clock;
const minutesOf = (d) => d.getHours() * 60 + d.getMinutes(), sameDay = (a, b) => a.toDateString() === b.toDateString(), words = (d, about) => d.toLocaleDateString("en-GB", about);
export const isOpen = () => !!open;

// ---------------------------------------------------------------- set it

// Light at once, everything that needs thinking when your finger rests.
function moved(rest) { ui.shine(); button(); clearTimeout(soon); if (rest) settle(); else { clock.rush(true); soon = setTimeout(settle, 350); } }
function settle() { clearTimeout(soon); if (playing) return; clock.rush(false); if (clock.moved() && clock.yearShown() === null && Math.abs(clock.when() - Date.now()) < 180000) { clock.toNow(); ui.shine(); button(); }      // that is just now
  const day = clock.cityTime().toDateString(); ui.settled(day !== dayWas); dayWas = day; settledAt = Date.now(); if (open) draw(); }
const setMoment = (day, m, rest) => { clock.setTo(clock.momentOf(day.getFullYear(), day.getMonth(), day.getDate(), m)); moved(rest); };
export function setDate(d, rest = true) { leaveYears(); const now = clock.cityTime(); clock.setTo(clock.momentOf(d.getFullYear(), d.getMonth(), d.getDate(), minutesOf(now))); moved(rest); }
function setYear(y, soft) { const last = thisYear(), whole = Math.floor(y); clock.setYear(whole >= last ? null : whole); W.showYear(whole >= last ? null : y, soft); document.body.classList.toggle("past", clock.yearShown() !== null); ui.shine(); button(); }
function leaveYears() { if (clock.yearShown() === null) return; clock.setYear(null); W.showYear(null); document.body.classList.remove("past"); }
export function toNow() { if (!clock.away() && !playing) return; stop(); quiet(); held = null; leaveYears(); clock.toNow(); month = null; clearTimeout(soon); ui.shine(); button(); settle(); }
const thisYear = () => clock.cityTime(Date.now()).getFullYear();

// ---------------------------------------------------------------- play

function stop() { if (!playing) return; playing(); playing = null; held = null; clock.rush(false); if (open === "year" && clock.yearShown() !== null) W.showYear(clock.yearShown()); }
function play() {
  if (playing) { stop(); return settle(); } if (open === "time") return playDay(); const input = $("when").querySelector("input[type=range]"); if (!input) return; let at = +input.value; if (at >= +input.max - 1) at = +input.min; clock.rush(true); let drawn = -1, input1 = null; const high = +input.max, pace = (y) => (y < 1850 ? 40 : 10);      // most of what stands today is from after 1850
  playing = onFrame((gone) => { at += Math.min(gone, 0.1) * pace(at); const end = at >= high; if (end) at = high; setYear(at, true); if (Math.floor(at) !== drawn) { drawn = Math.floor(at); say(); } if (!input1?.isConnected) input1 = $("when").querySelector("input[type=range]"); if (input1) input1.value = at; if (end) { stop(); settle(); } return true; }); draw(); redraw();
}
// The sun goes round once, and ends where it began.
function playDay() { const { day, m } = nowShown(); let gone1 = 0, drawn = -1; clock.rush(true); playing = onFrame((gone) => { gone1 = Math.min(1440, gone1 + (Math.min(gone, 0.1) * 1440) / DAY); const at = (m + gone1) % 1440; held = { day, m: at }; if (Math.floor(at) !== drawn) { drawn = Math.floor(at); clock.setTo(clock.momentOf(day.getFullYear(), day.getMonth(), day.getDate(), drawn)); ui.shine(); button(); } say(); if (gone1 >= 1440) { stop(); settle(); } return true; }); draw(); redraw(); }
// The sun slides to where you want it, along its line.
let gliding = null, held = null; const quiet = () => { gliding?.(); gliding = null; }, nowShown = () => held ?? (() => { const d = clock.cityTime(); return { day: new Date(d.getFullYear(), d.getMonth(), d.getDate()), m: minutesOf(d) }; })();
function glide(m, then) { stop(); quiet(); const from = nowShown(), end = () => { quiet(); held = null; if (then) then(); else setMoment(from.day, m, true); say(); }; if (matchMedia("(prefers-reduced-motion: reduce)").matches) return end(); let t = 0; gliding = onFrame((gone) => { t = Math.min(1, t + Math.min(gone, 0.05) / 0.5); const e = 1 - (1 - t) ** 3; held = { day: from.day, m: from.m + (m - from.m) * e }; setMoment(from.day, held.m); say(); if (t >= 1) end(); return true; }); redraw(); }
const SUN = { grab: () => { stop(); quiet(); }, drag: (day, m) => { held = { day, m }; setMoment(day, m); say(); }, dragDay: (day) => { const { m } = nowShown(); held = { day, m }; setMoment(day, m); say(); }, rest: () => { held = null; moved(true); }, calendar: () => show("date"), arrives: () => ui.arrives() };

// ---------------------------------------------------------------- the button in the search bar

function button() {
  const now = clock.cityTime(), y = clock.yearShown(), today = clock.cityTime(Date.now()), text = y !== null ? String(y) : clockSays(minutesOf(now)) + (sameDay(now, today) ? "" : ", " + words(now, { day: "numeric", month: "short", ...(now.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }) }));
  if ($("time").textContent !== text) $("time").textContent = text; $("time").setAttribute("aria-label", (clock.away() ? "You look at " : "It is ") + text + " in " + index.name + ". Change the time"); $("time").setAttribute("aria-expanded", String(!!open)); $("find").classList.toggle("away", clock.away()); reminder();
}
// With the panel closed, one line says why the bar is blue, and brings you back.
function reminder() {
  if (open) return; const box = $("when"), { h } = ui; if (!clock.away()) { if (box.classList.contains("mini")) { box.classList.remove("mini"); box.hidden = true; box.replaceChildren(); } return; }
  if (!box.classList.contains("mini")) { box.classList.add("mini"); box.hidden = false; box.replaceChildren(h("span", {}), h("button", { type: "button", class: "chip", onclick: toNow }, "Back to now")); } const says = clock.yearShown() !== null ? "You set another year" : "You set another time"; if (box.firstChild.textContent !== says) box.firstChild.textContent = says;
}

// ---------------------------------------------------------------- the panel

export function show(what) { stop(); quiet(); held = null; if (what && !open) ui.opened(); open = what; month = null; if (what === "year") askYears(); if (what && what !== "year") leaveYears(); draw(); button(); ui.shine(); }
async function askYears() { if (years) return; try { years = await W.loadYears(); } catch (error) { console.warn(error.message); years = { lost: true }; } if (open === "year") draw(); }
let line = null, sun = null;
function say() { if (!line) return; if (open === "time" && sun) { const { day, m } = nowShown(); sun.show(day, m); } const now = clock.cityTime(), y = clock.yearShown(); line.time.textContent = clockSays(minutesOf(now)); line.date.textContent = words(now, { day: "numeric", month: "long" }); line.year.textContent = String(y ?? now.getFullYear()); if (line.count) line.count.textContent = countSays(y ?? thisYear()); if (line.back) line.back.hidden = !clock.away(); }
const countSays = (y) => { let n = 0; for (let k = 0; k <= y - years.first && k < years.count.length; k++) n += years.count[k]; return y >= thisYear() ? "Today: all " + years.all.toLocaleString("en-GB") + " buildings" : n.toLocaleString("en-GB") + " of today’s buildings were there in " + y; };
function draw() {
  const box = $("when"), { h } = ui; box.classList.remove("mini"); box.hidden = !open; if (open !== "time") sun = null; if (sun?.root.isConnected) { line.notes.replaceChildren(...[].concat(ui.notes()).filter(Boolean)); line.play.textContent = playing ? "Stop" : "Play"; return say(); }      // the sun stays under your finger
  if (!open) { line = null; return box.replaceChildren(); }
  const part = (id, label) => h("button", { type: "button", "aria-pressed": String(open === id), "aria-label": label, onclick: () => { if (open !== id) show(id); } }), had = document.activeElement?.closest?.("#when .parts") ? open : null; line = { time: part("time", null), date: part("date", null), year: part("year", null) };
  const playable = open === "time" || (open === "year" && years && !years.lost && years.known > years.all * 0.2); line.back = h("button", { type: "button", class: "chip", onclick: toNow }, "Now"); line.play = playable ? h("button", { type: "button", class: "chip", onclick: play }, playing ? "Stop" : "Play") : null; box.classList.toggle("sunny", open === "time");
  box.replaceChildren(h("div", { class: "head" }, h("div", { class: "parts" + (clock.yearShown() !== null ? " years" : "") }, line.time, h("i", {}, "·"), line.date, h("i", {}, "·"), line.year), h("button", { type: "button", class: "off", "aria-label": "Close the time", onclick: () => { stop(); settle(); show(null); } }, "×")),
    ...(open === "time" ? timePart(h) : open === "date" ? datePart(h) : yearPart(h)).filter(Boolean), h("div", { class: "foot" }, open === "time" ? quick(h) : null, line.play, line.back)); say(); if (had) line[had]?.focus();
}
function timePart(h) { sun = makeSun({ h, ...SUN }); line.notes = h("p", { class: "soft" }, ...[].concat(ui.notes()).filter(Boolean)); return [sun.root, line.notes]; }
const quick = (h) => [["Sunrise", () => clock.sunTimes(nowShown().day).up], ["Noon", () => 720], ["Sunset", () => clock.sunTimes(nowShown().day).down]].map(([name, at]) => h("button", { type: "button", class: "chip", onclick: () => { const m = at(); if (m !== null) glide(m); } }, name));
function datePart(h) {
  const now = clock.cityTime(), today = clock.cityTime(Date.now()); month ??= new Date(now.getFullYear(), now.getMonth(), 1); const turn = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); draw(); }, first = (month.getDay() + 6) % 7, long = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return [h("div", { class: "month" }, h("button", { type: "button", "aria-label": "The month before", onclick: () => turn(-1) }, "‹"), h("b", { "aria-live": "polite" }, words(month, { month: "long", year: "numeric" })), h("button", { type: "button", "aria-label": "The next month", onclick: () => turn(1) }, "›")),
    h("div", { class: "days" }, ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => h("small", {}, d)), Array.from({ length: first }, () => h("span", {})), Array.from({ length: long }, (_, k) => { const d = new Date(month.getFullYear(), month.getMonth(), k + 1); return h("button", { type: "button", "aria-label": words(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), "aria-pressed": String(sameDay(d, now)), class: sameDay(d, today) ? "today" : null, onclick: () => { setDate(d); } }, String(k + 1)); })), h("p", { class: "soft" }, ...ui.notes())];
}
function yearPart(h) {
  if (!years) return [h("p", { class: "soft" }, "Getting the years…")]; if (years.lost) return [h("p", { class: "soft" }, "The years are not there right now.")];
  if (years.known < years.all * 0.2) return [h("p", {}, "We know the year of only " + years.known + " of the " + years.all.toLocaleString("en-GB") + " buildings here, so we cannot show " + index.name + " growing."), ui.from()];
  // It starts where one in a thousand of the buildings stood.
  let sum = 0, from = 0; while (sum < years.known / 1000) sum += years.count[from++]; from = Math.floor((years.first + from) / 10) * 10; const last = thisYear();
  const input = h("input", { type: "range", class: "line", min: from, max: last, step: "any", value: Math.max(from, clock.yearShown() ?? last), "aria-label": "Year", style: "--way:linear-gradient(90deg,#eceae4,#d9a889 60%,#c8522b)" }); input.oninput = () => { stop(); setYear(Math.round(+input.value)); say(); }; input.onchange = () => { setYear(Math.round(+input.value)); settle(); };
  input.onkeydown = (e) => { const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key]; if (!step) return; e.preventDefault(); input.value = Math.round(+input.value) + step; input.oninput(); clearTimeout(soon); soon = setTimeout(settle, 350); };
  line.count = h("b", { role: "status" }); const pale = years.all - years.known;
  return [input, h("div", { class: "ends" }, h("small", {}, String(from)), h("small", {}, "today")), line.count, h("p", { class: "soft" }, "This is the age of the buildings that stand today, not a picture of the past. What was torn down is missing, and streets, trees and water are as they are now."), h("p", { class: "soft" }, "Orange was new then: up to ten years old. " + (pale ? "Pale grey: we do not know the year (" + pale.toLocaleString("en-GB") + " buildings)." : "")), ui.from()];
}

// ---------------------------------------------------------------- begin

export function setup(all) {
  ui = all; dayWas = clock.cityTime().toDateString(); $("time").hidden = false; $("time").onclick = () => show(open ? null : "time"); button();
  setInterval(() => { if (playing || clock.rushing() || document.visibilityState !== "visible") return; button(); if (clock.yearShown() !== null) return; if (open === "time" && !held && !sun?.held) say(); if (clock.cityTime().toDateString() !== dayWas) settle(); else if (Date.now() - settledAt > 60000) { settledAt = Date.now(); ui.shine(); } }, 1000);
}

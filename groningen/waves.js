// The sea at a beach: how high the waves are, the tide and the water. Only Santa Barbara and Long Beach.
// The waves come out of a model for the open sea, so they are always "estimated". Nothing here says that it is safe.
import { CITY } from "./world.js";
import * as clock from "./clock.js";
import * as store from "./app/js/store.js";

export const has = CITY === "santa-barbara" || CITY === "long-beach";
let ui = null, sea = null, asked = 0; const FROM = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"], side = (deg) => FROM[Math.round(deg / 45) % 8];
export async function load() {
  if (!has || Date.now() - asked < 1500000) return; asked = Date.now();
  try { const answer = await fetch("../live/sea-" + CITY + ".json"); if (!answer.ok) throw new Error("no answer"); sea = await answer.json(); ui.changed(); } catch { asked = Date.now() - 1440000; /* without the sea the rest still works; asked again in a minute */ }
}
const stampOf = (d) => d.getFullYear() + "-" + [d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-") + " " + [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
// The hour that is shown. Null when the model does not reach that far.
function now() {
  const all = sea?.waves; if (!all || clock.yearShown() !== null) return null; const k = all.time.indexOf(stampOf(clock.cityTime()).slice(0, 13).replace(" ", "T") + ":00"); if (k < 0 || all.wave_height[k] === null) return null;
  return { high: all.wave_height[k], seconds: all.wave_period[k], from: all.wave_direction[k], water: all.sea_surface_temperature[k] };
}
const size = (m) => (m < 0.5 ? "small" : m < 1 ? "up to your waist" : m < 1.5 ? "up to your chest" : m < 2 ? "about as high as you" : "higher than you"), feet = (m) => m.toFixed(1) + " m (" + Math.round(m * 3.281) + " ft)";
function tide() {
  if (!sea?.tides || clock.yearShown() !== null) return null; const at = stampOf(clock.cityTime()), next = sea.tides.filter((one) => one.t > at).slice(0, 2); if (!next.length || sea.tides[0].t.slice(0, 10) > at.slice(0, 10)) return null;
  return { goes: next[0].type === "H" ? "coming in" : "going out", next };
}
export const where = CITY === "long-beach" ? "On open water, estimated" : "At the beach, estimated";
export const line = () => { const one = now(); return has && one ? "Waves of about " + feet(one.high) + ", water " + Math.round(one.water) + "°" : null; };
// All of it, for the page of a beach and for the list of beaches.
export function part() {
  if (!has) return null; const { h, fact, from } = ui, one = now(), t = tide(), b = !clock.moved() && sea?.buoy && Date.now() / 1000 - sea.buoy.at < 10800 ? sea.buoy : null;
  const care = h("p", { class: "note" }, "Look at the sea yourself before you go in. This does not know about currents, rocks or dirty water.");
  if (!one && !t) return h("section", { class: "waves" }, h("h2", {}, "Waves"), h("p", { class: "soft" }, sea ? "We do not know the sea at the time you look at." : "The sea is not known right now."), care);
  return h("section", { class: "waves" }, h("h2", {}, "Waves"), CITY === "long-beach" ? h("p", {}, "A long breakwater keeps most waves away from the coast of Long Beach. Before it was there, people came here to surf.") : null,
    h("dl", {}, one ? [fact(CITY === "long-beach" ? "Height, on open water" : "Height", feet(one.high) + (CITY === "long-beach" ? "" : ", " + size(one.high)), "e"), fact("Time between waves", Math.round(one.seconds) + " seconds", "e"), fact("They come from", "the " + side(one.from), "e"), fact("Water", Math.round(one.water) + "°C (" + Math.round(one.water * 1.8 + 32) + "°F)", "e")] : null, b ? fact("A buoy out at sea", feet(b.high) + ", " + Math.round(b.seconds) + " seconds", "m") : null,
      t ? [fact("The tide is", t.goes), t.next.map((n) => fact(n.type === "H" ? "High tide" : "Low tide", n.t.slice(11) + (n.t.slice(0, 10) > stampOf(clock.cityTime()).slice(0, 10) ? " tomorrow" : "") + ", " + (+n.v).toFixed(1) + " m"))] : null),
    h("p", { class: "soft" }, one ? "The waves come from a model for the open sea near here. At the beach itself they can be lower or higher." : "", t ? " Tides are predicted, counted from the usual low water." : ""), care, from("meteo-sea", t ? "tides" : [], b ? "buoy" : [], CITY === "long-beach" ? "breakwater" : []));
}
export function setup(given) { ui = given; load(); setInterval(load, 60000); }


// Everything about places that is not about drawing: opening hours, kinds of food, smooth streets, and trips.

import { trafficOn } from "../routes.js";
import { metresBetween } from "../network.js";

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const minutes = (text) => { const [h, m] = text.split(":"); return +h * 60 + +m; };
const clock = (m) => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

// Reads the usual ways of writing opening hours. Anything unusual gives null: better no answer than a wrong one.
export function openNow(text, now = new Date()) {
  if (!text) return null;
  if (text.trim() === "24/7") return { open: true, until: null };
  const week = Array.from({ length: 7 }, () => []), today = (now.getDay() + 6) % 7, at = now.getHours() * 60 + now.getMinutes();
  for (const rule of text.split(/;|,\s+(?=(?:Mo|Tu|We|Th|Fr|Sa|Su)\b)/).map((one) => one.trim()).filter(Boolean)) {
    if (/^(PH|SH)\b/.test(rule)) continue;
    const date = rule.match(/^(?:(\d{4}) )?([A-Z][a-z]{2}) (\d{1,2})(?:-(\d{1,2}))? /);
    if (date && MONTHS.includes(date[2])) {
      const day = now.getDate(); if ((!date[1] || +date[1] === now.getFullYear()) && MONTHS[now.getMonth()] === date[2] && day >= +date[3] && day <= +(date[4] ?? date[3])) return null;
      continue;
    }
    const parts = rule.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:(?:-|,\s?)(?:Mo|Tu|We|Th|Fr|Sa|Su|PH))*)?\s*(off|closed|\d{1,2}:\d\d\s?-\s?\d{1,2}:\d\d(?:,\s?\d{1,2}:\d\d\s?-\s?\d{1,2}:\d\d)*)$/);
    if (!parts) return null;
    const on = new Set();
    if (!parts[1]) DAYS.forEach((_, k) => on.add(k));
    else for (const piece of parts[1].split(",").map((one) => one.trim())) { const [a, b = a] = piece.split("-").map((one) => DAYS.indexOf(one)); if (a < 0 || b < 0) continue; for (let k = a; ; k = (k + 1) % 7) { on.add(k); if (k === b) break; } }
    const times = /off|closed/.test(parts[2]) ? [] : parts[2].split(",").map((one) => { const [a, b] = one.split("-").map((t) => minutes(t.trim())); return [a, b <= a ? b + 1440 : b]; });
    for (const k of on) week[k] = times;
  }
  for (const [a, b] of week[today]) if (at >= a && at < b) return { open: true, until: clock(b) };
  for (const [, b] of week[(today + 6) % 7]) if (at + 1440 < b) return { open: true, until: clock(b) };
  const later = week[today].map(([a]) => a).filter((a) => a > at).sort((x, y) => x - y)[0];
  return { open: false, from: later === undefined ? null : clock(later) };
}
export function hoursOf(place) {
  const now = openNow(place.hours);
  if (!now) return place.hours ? "Hours: " + place.hours : "Hours not known";
  return now.open ? "Open now" + (now.until ? ", until " + now.until : "") : now.from ? "Closed, opens at " + now.from : "Closed now";
}

export const TASTES = [["Anything", () => true], ["Coffee", (one) => one.t === "cafe"], ["Quick bite", (one) => one.t === "fast_food" || one.t === "ice_cream"], ["Sit down", (one) => one.t === "restaurant"], ["Drinks", (one) => one.t === "pub" || one.t === "bar"]];
const WORDS = { cafe: "café", fast_food: "quick bite", ice_cream: "ice cream", drinking_water: "drinking water", toilets: "toilet", hairdresser: "hairdresser", supermarket: "supermarket", bakery: "bakery", mall: "shopping centre" };
export const kindOf = ({ k, t }) => WORDS[t] ?? (k === "shop" && t !== "yes" ? t.replaceAll("_", " ") + " shop" : t === "yes" ? "shop" : t.replaceAll("_", " "));
export const dishes = (place) => (place.cuisine ? place.cuisine.split(";").slice(0, 2).map((one) => one.trim().replaceAll("_", " ")).join(", ") : "");

// Calm streets where the ground is known to be smooth.
export function smoothStreets(network, roughness) {
  const names = new Map();
  for (let i = 0; i < network.count; i++) if (network.name(i) && network.kind(i) !== "steps" && roughness.state[i] >= 2 && roughness.value[i] <= 3 && trafficOn(network, i) <= 0.36) { if (!names.has(network.name(i))) names.set(network.name(i), []); names.get(network.name(i)).push(i); }
  const found = [];
  for (const [name, all] of names) {
    const middle = (i) => { const line = network.line(i); return line[line.length >> 1]; }, longest = all.reduce((a, b) => (network.length[b] > network.length[a] ? b : a)), at = middle(longest);
    const near = all.filter((i) => metresBetween(middle(i), at) < 350), metres = near.reduce((s, i) => s + network.length[i], 0);
    if (metres < 180) continue;
    const rough = near.reduce((s, i) => s + roughness.value[i] * network.length[i], 0) / metres;
    found.push({ kind: "smooth", name, at, lines: near.map((i) => network.line(i)), metres, rough, paving: roughness.paving(longest), felt: near.some((i) => roughness.state[i] === 3), score: Math.min(1, metres / 500) * (1 - rough / 5) });
  }
  return found.sort((a, b) => b.score - a.score);
}

// Three suggestions near you. used: what you have already seen.
export function suggest(spots, me, used, eat) {
  const list = [];
  for (const spot of spots) {
    if (used.has(spot)) continue;
    const far = metresBetween(spot.at, me); if (far > 3500) continue;
    let worth = spot.fit * Math.exp(-far / 900), food = null, best = 0;
    if (eat) {
      for (const place of eat) { const near = metresBetween(place.at, spot.at); if (near > 250 || used.has(place)) continue; const now = openNow(place.hours), v = (now ? (now.open ? 1 : 0.12) : 0.5) * Math.exp(-near / 160) * (place.website ? 1 : 0.9); if (v > best) { best = v; food = { place, metres: near }; } }
      if (!food) continue; worth *= best;
    }
    list.push({ spot, food, worth });
  }
  const three = [];
  while (three.length < 3) {
    let top = null, most = 0;
    for (const one of list) {
      if (three.some((other) => metresBetween(other.spot.at, one.spot.at) < 150 || (one.food && other.food.place === one.food.place))) continue;
      const v = one.worth * 0.25 ** three.filter((other) => other.spot.kind === one.spot.kind).length; if (v > most) { most = v; top = one; }
    }
    if (!top) break; three.push(top);
  }
  return three;
}

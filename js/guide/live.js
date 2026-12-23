// What changes during the day: rain, wind, roadworks and events. The site itself fetches these every quarter
// of an hour (.github/live.py), so this only ever talks to our own address, and nobody hears where you are.

import { info, metresBetween } from "./city.js";

const WET = 5;                                 // hundredths of a millimetre in 5 minutes; less than this is hardly rain
const AGAIN = 10 * 60000, SOON = 7 * 86400000, CLOSE = 30;      // ms, ms, metres
export const credit = "Rain: KNMI, CC BY 4.0. Wind, and rain when KNMI is busy: Open-Meteo.com, CC BY 4.0. Roadworks and events: NDW.";
let data = null, asked = 0;
const wetFrom = () => (WET * data.rain.step) / 5;
const heard = [];
export const changed = (tell) => heard.push(tell);

async function refresh() {
  if (document.visibilityState !== "visible" || Date.now() - asked < AGAIN - 1000) return;
  asked = Date.now();
  try {
    const answer = await fetch("live/" + info.id + ".json", { cache: "no-cache" }); if (!answer.ok) return;
    const fresh = await answer.json(); if (fresh?.format !== 1) return;
    data = fresh; for (const tell of heard) tell();
  } catch { asked = 0; }                       // no internet: what we have stays, and gets too old by itself
}
export function start() { refresh(); setInterval(refresh, 60000); document.addEventListener("visibilitychange", refresh); }

// ---------------------------------------------------------------- rain

const clock = (when) => new Date(when).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
// Every step from now on: { from, to, sum } at one place, or an empty list when we do not know (any more).
function steps(at) {
  const rain = data?.rain; if (!rain) return [];
  const [west, south, east, north] = rain.box, c = Math.floor(((at[0] - west) / (east - west)) * rain.cols), r = Math.floor(((at[1] - south) / (north - south)) * rain.rows);
  if (c < 0 || r < 0 || c >= rain.cols || r >= rain.rows) return [];
  const long = rain.step * 60000, first = Date.parse(rain.start);
  // The first picture is the rain that just fell, in the step that ends at "start".
  return rain.sums.map((all, k) => ({ from: first + (k - 1) * long, to: first + k * long, sum: all ? all[r * rain.cols + c] : 0 })).filter((one) => one.to > Date.now());
}
export const knows = (at) => steps(at).length > 2;
export const isWet = (at) => { const [now] = steps(at); return !!now && now.sum >= wetFrom(); };
const minutes = (ms) => Math.max(5, Math.round(ms / 300000) * 5) + " minutes";
export function rainSays(at) {
  const all = steps(at); if (all.length < 3) return "";
  const now = Date.now();
  if (all[0].sum < wetFrom()) { const wet = all.find((one) => one.sum >= wetFrom()); return wet ? (wet.from - now < 300000 ? "Rain is about to start" : "Dry for " + minutes(wet.from - now)) : "Dry for at least " + minutes(all.at(-1).to - now); }
  const dry = all.findIndex((one, k) => all.slice(k, k + 3).every((next) => next.sum < wetFrom()) && k + 3 <= all.length);
  return dry < 0 ? "Rain for at least " + minutes(all.at(-1).to - now) : "Rain until about " + clock(all[dry].from);
}
// points: [[place, metres from the start]]. How many minutes of rain you would meet when you leave after "wait" ms;
// null when that is further ahead than we can see.
function wetMinutes(points, seconds, wait) {
  const metres = points.at(-1)[1] || 1, end = Date.now() + wait + seconds * 1000; let wet = 0;
  for (let t = 0; t < seconds; t += 60) {
    const [at] = points.find(([, far]) => far >= (t / seconds) * metres) ?? points.at(-1), when = Date.now() + wait + t * 1000, all = steps(at);
    if (!all.length || all.at(-1).to < Math.min(end, when)) return null;
    if ((all.find((one) => one.to > when)?.sum ?? 0) >= wetFrom()) wet++;
  }
  return wet;
}
export function whenToLeave(points, seconds) {
  const now = wetMinutes(points, seconds, 0); if (now === null) return "";
  if (!now) return "You stay dry if you leave now.";
  for (let wait = 5; wait <= 90; wait += 5) { const wet = wetMinutes(points, seconds, wait * 60000); if (wet === null) break; if (!wet) return "Leave " + wait + " minutes later and you stay dry."; }
  return "About " + now + (now === 1 ? " minute" : " minutes") + " of rain on the way, and waiting does not help soon.";
}

// ---------------------------------------------------------------- wind

const FROM = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
export function windSays() {
  const wind = data?.wind; if (!wind) return "";
  const k = Math.floor((Date.now() - Date.parse(wind.start)) / 3600000); if (!(k >= 0 && k < wind.speed.length)) return "";
  return "Wind " + Math.round(wind.speed[k]) + " km/h from the " + FROM[Math.round(wind.from[k] / 45) % 8] + (wind.gust[k] >= 45 ? ", gusts of " + Math.round(wind.gust[k]) : "");
}
export const age = () => { const m = data ? Math.round((Date.now() - Date.parse(data.rain?.start ?? data.made)) / 60000) : 0; return m < 1 ? "just now" : m < 100 ? m + " minutes ago" : Math.round(m / 60) + " hours ago"; };

// ---------------------------------------------------------------- roadworks and events

const spans = (one) => (one.periods.length ? one.periods : [[one.from, one.to]]).map(([from, to]) => [Date.parse(from), to ? Date.parse(to) : Infinity]);
export const isOn = (one) => spans(one).some(([from, to]) => from <= Date.now() && Date.now() < to);
// What is on now or within a week.
export const works = () => (data?.works?.list ?? []).filter((one) => spans(one).some(([from, to]) => to > Date.now() && from < Date.now() + SOON));
const day = (when) => new Date(when).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export function whenSays(one) {
  const next = spans(one).filter(([, to]) => to > Date.now()).sort((a, b) => a[0] - b[0])[0]; if (!next) return "Over";
  const [from, to] = next, same = day(from) === day(to);
  if (from <= Date.now()) return to === Infinity ? "Now" : "Now, until " + (same || to - Date.now() < 86400000 ? clock(to) : day(to));
  return day(from) + ", " + clock(from) + (to === Infinity ? "" : same ? " to " + clock(to) : " until " + day(to));
}
export const title = (one) => (one.k === "event" ? "Event" : "Roadworks");
// Roadworks and events that you pass right now.
export const onTheWay = (line) => works().filter((one) => isOn(one) && line.some((point) => [one.at, ...(one.closed ?? []).flat()].some((at) => Math.abs(at[1] - point[1]) < 0.0004 && metresBetween(at, point) < CLOSE)));

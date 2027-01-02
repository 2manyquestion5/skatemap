// One clock for the whole map: the light, the trees, what is open, the buses, your trip. Most of the time it is just now.
// You can set it to another moment, and it runs on from there. Or you look at a year, and then the hour does not count. No screen in here.
import { index } from "./world.js";

let off = 0, set = false, year = null, hand = false;
export const when = () => Date.now() + off, moved = () => set, yearShown = () => year, away = () => set || year !== null;
// While your finger is on the line, or while it plays: things that need a real pace, like buses, wait.
export const rushing = () => hand, still = () => hand || year !== null, rush = (yes) => { hand = yes; };
export function setTo(t) { off = t - Date.now(); set = true; year = null; }
export function setYear(y) { year = y; }
export function toNow() { off = 0; set = false; year = null; hand = false; }

const parts = new Intl.DateTimeFormat("en-GB", { timeZone: index.zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" });
const read = (t) => Object.fromEntries(parts.formatToParts(t).map((one) => [one.type, +one.value]));
// The time in the city as a date with the hours of the city in it, also when you look from the other side of the world.
export const cityTime = (t = when()) => { const p = read(t); return new Date(p.year, p.month - 1, p.day, p.hour, p.minute); };
// And back: the real moment at which the clock of the city says this. Twice, because the clock may change in between.
export function momentOf(y, month, day, minutes) { const goal = Date.UTC(y, month, day, 0, minutes); let t = goal; for (let k = 0; k < 2; k++) { const p = read(t); t += goal - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); } return t; }

// Where the sun is: how high, and which way, in degrees.
export function sunAt(when1) { const d = when1 / 86400000 + 2440587.5 - 2451545, g = ((357.529 + 0.98560028 * d) * Math.PI) / 180, q = 280.459 + 0.98564736 * d, l = ((q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI) / 180, e = (23.439 * Math.PI) / 180, ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), [lon, lat] = index.middle, ha = ((((18.697374558 + 24.06570982441908 * d) * 15 + lon) * Math.PI) / 180 - ra), f = (lat * Math.PI) / 180, high = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(ha)), side = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(ha)); return [(high * 180) / Math.PI, (((side * 180) / Math.PI) + 360) % 360]; }
// When it comes up and goes down on the day that is shown, in minutes. Null when it does not.
export function sunTimes(day) { const start = momentOf(day.getFullYear(), day.getMonth(), day.getDate(), 0); let up = null, down = null, was = sunAt(start)[0] > -0.83; for (let m = 1; m < 1440; m++) { const now = sunAt(start + m * 60000)[0] > -0.83; if (now && !was) up = m; if (!now && was) down = m; was = now; } const wall = (m) => { if (m === null) return null; const d = cityTime(start + m * 60000); return d.getHours() * 60 + d.getMinutes(); }; return { up: wall(up), down: wall(down), long: up === null || down === null ? null : down - up }; }
export const clockSays = (minutes) => String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(Math.floor(minutes % 60)).padStart(2, "0");

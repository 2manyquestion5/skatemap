// A way seen from the side: how high it goes, what it is made of, how bumpy it is, and your ride standing on it.

import { network, after, felt } from "./city.js";
import { groundOf, pattern } from "./paving.js";
import { sideBits } from "./boards.js";
import { svg } from "../page.js";

const chance = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const STEP = 3, WIDE = 64, TALL = 38.4;       // pixels: between two points of the ground, and the size of your ride
const brush = new Map();

const lookOf = ({ place, street }) => groundOf(street < 0 ? null : place === "sidewalk" ? network.fact("sidewalk_paving", street) ?? "tiles" : after.paving(street));
function tree(pen, x, y, size) {
  pen.fillStyle = "#6b4a34"; pen.fillRect(x - 1.5, y - 14 * size, 3, 14 * size);
  pen.fillStyle = "#3f8f62"; pen.beginPath(); pen.arc(x, y - 19 * size, 9 * size, 0, 7); pen.fill();
}
function car(pen, x, y, colour) {
  pen.fillStyle = colour; pen.beginPath(); pen.roundRect(x - 13, y - 10, 26, 7, 2); pen.roundRect(x - 7, y - 15, 13, 7, 2); pen.fill();
  pen.fillStyle = "#1c1f27"; for (const dx of [-7, 7]) { pen.beginPath(); pen.arc(x + dx, y - 3, 3, 0, 7); pen.fill(); }
}

// track: { segments, metres, heights every 5 metres }. room: free pixels above the highest point.
// Gives back where the ground is, so that something can stand on it.
export function drawSide(canvas, track, room = 24) {
  const w = canvas.clientWidth, t = canvas.clientHeight, d = devicePixelRatio || 1; if (!w || !t) return null;
  canvas.width = w * d; canvas.height = t * d; const pen = canvas.getContext("2d"); pen.scale(d, d);
  const { heights, segments } = track, metres = track.metres || 1, low = Math.min(...heights), range = Math.max(7, Math.max(...heights) - low);
  const flat = (x) => { const q = Math.min(heights.length - 1, ((x / w) * metres) / 5), k = Math.floor(q); return t - 16 - ((heights[k] + ((heights[k + 1] ?? heights[k]) - heights[k]) * (q - k) - low) / range) * (t - 16 - room); };
  const at = (x) => { let left = (x / w) * metres; return segments.find((one) => (left -= one.metres) <= 0) ?? segments.at(-1); };
  const ground = (x) => { const k = Math.round(x / STEP); return flat(x) - chance(k) * Math.max(0, at(x).rough - 1.5) * 0.8; };
  for (let x = 14, k = 0; x < w; x += 19, k++) {
    const here = at(x);
    if (here.green >= 0.3 && chance(k + 40) < here.green) tree(pen, x, flat(x), 0.7 + chance(k) * 0.4);
    else if (here.traffic > 0.35 && k % 2 === 0 && chance(k + 90) < here.traffic) car(pen, x, flat(x), ["#dfe3ea", "#f4a259", "#8fb8de"][k % 3]);
  }
  let sum = 0;
  for (const one of segments) {
    const a = (sum / metres) * w, b = ((sum += one.metres) / metres) * w, look = lookOf(one), top = () => { for (let x = a; ; x = Math.min(b, x + STEP)) { pen.lineTo(x, ground(x)); if (x >= b) break; } };
    if (!brush.has(look.id)) { const p = pen.createPattern(pattern(look), "repeat"); p.setTransform(new DOMMatrix().scale(0.5)); brush.set(look.id, p); }
    pen.beginPath(); pen.moveTo(a, t); top(); pen.lineTo(b + 0.4, t); pen.fillStyle = brush.get(look.id); pen.fill();
    pen.beginPath(); top(); pen.strokeStyle = felt.has(one.street) ? "#ffc52e" : "#fff8e8"; pen.lineWidth = 2.5; pen.stroke();
  }
  return { w, metres, ground };
}

export const rider = (gear) => svg("svg", { class: "rider", viewBox: "0 0 160 96", "aria-hidden": "true" }, sideBits(gear));
export function stand(element, land, head) {
  if (!land) return;
  const { w, metres, ground } = land, x = Math.max(WIDE / 2, Math.min(w - WIDE / 2, (head / metres) * w)), reach = WIDE * 0.22;
  const back = ground(x - reach), front = ground(x + reach), tilt = (Math.atan2(front - back, 2 * reach) * 180) / Math.PI;
  element.style.transform = "translate(" + (x - WIDE / 2).toFixed(1) + "px," + ((back + front) / 2 - TALL).toFixed(1) + "px) rotate(" + tilt.toFixed(1) + "deg)";
}

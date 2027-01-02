// What you ride, drawn from its real sizes: a wider deck is drawn wider, trucks that are too narrow
// look too narrow, and a riser lifts the board. Colours, graphics and stickers are yours.

import { svg } from "../page.js";
import { INK, COLOURS, GRAPHICS, BOARDS, lookOf, readableOn, sideParts } from "../drawings.js";

const INCH = 7.3;                              // pixels for an inch, across
const SHAPES = { skateboard: [30, "M20 44Q20 6 50 6T80 44V206Q80 244 50 244T20 206Z", 56, 194], cruiser: [28, "M22 70Q24 22 50 22T78 70L74 214Q73 226 64 226H36Q27 226 26 214Z", 64, 188], longboard: [30, "M50 2Q80 40 80 112Q80 190 50 248Q20 190 20 112Q20 40 50 2Z", 38, 208] };
export const isBoard = (gear) => BOARDS.includes(gear.kind);
const START = { skateboard: { width: 8.25, axle: 8.25, stand: "mid", riser: 0 }, cruiser: { width: 8.5, axle: 8.25, stand: "mid", riser: 3 }, longboard: { width: 9.5, axle: 9.75, stand: "high", riser: 0 }, inline: { count: 4 }, bike: { crate: false }, shoes: {} };
export const spec = (gear, key) => gear[key] ?? START[gear.kind][key];

export const METALS = { silver: "#a9b0bc", black: "#3a404c", gold: "#e3b341", white: "#fff6e0", red: "#e23f22", blue: "#2f55e7" };
export const RUBBER = { cream: "#fff6e0", orange: "#ff9d5c", pink: "#ff86b8", mint: "#5fd6a4", blue: "#6d8bff", yellow: "#ffd447", black: "#3a404c" };
const wheelColour = (gear) => RUBBER[gear.wheels] ?? (gear.hardness < 88 ? RUBBER.orange : RUBBER.cream), metal = (gear) => METALS[gear.metal] ?? METALS.silver;
export const wheelsNow = (gear) => gear.wheels ?? (gear.hardness < 88 ? "orange" : "cream"), metalNow = (gear) => gear.metal ?? "silver";

const MORE = {
  dots: { label: "Dots", draw: (c) => Array.from({ length: 40 }, (_, k) => svg("circle", { cx: 14 + (k % 5) * 18 + (Math.floor(k / 5) % 2) * 9, cy: 70 + Math.floor(k / 5) * 16, r: 4.5, fill: c })) },
  bands: { label: "Bands", draw: (c) => [[92, 5], [104, 8], [120, 11], [139, 14], [161, 17]].map(([y, t]) => svg("rect", { x: 0, y, width: 100, height: t, fill: c })) },
  drip: { label: "Drip", draw: (c) => svg("path", { d: "M0 0H100V92Q92 92 92 80T84 80V138Q84 146 77 146T70 138V96Q70 88 64 88T58 96V168Q58 176 51 176T44 168V104Q44 96 38 96T32 104V130Q32 138 25 138T18 130V86Q18 78 9 78T0 86Z", fill: c }) },
};
export const ART = { ...GRAPHICS, ...MORE };

// Small stickers in a box of 24, around their middle.
const ring = { stroke: INK, "stroke-width": 1.6, "stroke-linejoin": "round" };
export const STICKERS = {
  smile: ["Smile", () => [svg("circle", { r: 11, fill: "#ffd447", ...ring }), svg("path", { d: "M-5 2Q0 9 5 2", fill: "none", stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }), svg("circle", { cx: -4, cy: -3, r: 1.6, fill: INK }), svg("circle", { cx: 4, cy: -3, r: 1.6, fill: INK })]],
  star: ["Star", () => svg("path", { d: "M0 -12L3.3 -4L12 -3.4L5.3 2.2L7.4 10.6L0 6L-7.4 10.6L-5.3 2.2L-12 -3.4L-3.3 -4Z", fill: "#fff6e0", ...ring })],
  heart: ["Heart", () => svg("path", { d: "M0 10C-16 -1 -9 -12 0 -5C9 -12 16 -1 0 10Z", fill: "#ff86b8", ...ring })],
  bolt: ["Bolt", () => svg("path", { d: "M3 -12L-8 2H-1L-3 12L8 -3H1Z", fill: "#ffd447", ...ring })],
  eye: ["Eye", () => [svg("path", { d: "M-12 0Q0 -12 12 0Q0 12 -12 0Z", fill: "#fff", ...ring }), svg("circle", { r: 4.6, fill: "#2f55e7" }), svg("circle", { r: 2, fill: INK })]],
  flame: ["Flame", () => [svg("path", { d: "M0 12C-12 10 -10 -1 -4 -5C-4 -1 -1 -1 0 -12C8 -6 13 9 0 12Z", fill: "#ff5a3c", ...ring }), svg("path", { d: "M0 10C-5 8 -3 3 0 0C4 4 5 8 0 10Z", fill: "#ffd447" })]],
  flower: ["Flower", () => [[0, 72, 144, 216, 288].map((a) => svg("ellipse", { cy: -7, rx: 4.4, ry: 5.4, fill: "#fff6e0", ...ring, transform: "rotate(" + a + ")" })), svg("circle", { r: 4, fill: "#ff9d5c", ...ring })]],
  ball: ["Eight ball", () => [svg("circle", { r: 11, fill: INK, stroke: "#fff6e0", "stroke-width": 1.6 }), svg("circle", { r: 5.4, fill: "#fff" }), svg("text", { y: 3, "text-anchor": "middle", "font-size": 8.5, "font-weight": 700, fill: INK }, "8")]],
};
export const sticker = ({ s, x = 0, y = 0, r = 0 }, n) => svg("g", { transform: "translate(" + x + " " + y + ") rotate(" + r + ")", "data-n": n, class: "sticker" }, STICKERS[s]?.[1]());
export const stickerSign = (s) => svg("svg", { viewBox: "-14 -14 28 28", "aria-hidden": "true" }, STICKERS[s][1]());

let count = 0;
// The underside, 120 by 256.
export function deckView(gear, km = 0) {
  const [half, d, front, back] = SHAPES[gear.kind], look = lookOf(gear), id = "under-" + count++, wide = (spec(gear, "width") * INCH) / 2 / half, reach = (spec(gear, "axle") * INCH) / 2, riser = spec(gear, "riser");
  const size = gear.wheel * 0.34, soft = gear.hardness < 88, body = "translate(" + (60 - 50 * wide) + " 3) scale(" + wide + " 1)";
  const truck = (y) => svg("g", { transform: "translate(60 " + (y + 3) + ")" },
    riser > 0 && svg("rect", { x: -14 - riser * 0.35, y: -16 - riser * 0.35, width: 28 + riser * 0.7, height: 32 + riser * 0.7, rx: 5, fill: "#ff5a3c", stroke: INK, "stroke-width": 1.5 }),
    svg("rect", { x: -11, y: -13, width: 22, height: 26, rx: 4, fill: metal(gear), stroke: INK, "stroke-width": 1.5 }), svg("rect", { x: -reach + 4, y: -4, width: reach * 2 - 8, height: 8, rx: 3, fill: metal(gear), stroke: INK, "stroke-width": 1.5 }), svg("circle", { r: 4.5, fill: look.second, stroke: INK, "stroke-width": 1.5 }),
    [-reach, reach - 13].map((x) => svg("rect", { x, y: -size / 2, width: 13, height: size, rx: soft ? 6 : 3, fill: wheelColour(gear), stroke: INK, "stroke-width": 2 })));
  const scratches = Array.from({ length: Math.min(16, Math.floor(km / 3)) }, (_, k) => svg("path", { d: "M" + (24 + ((k * 37) % 44)) + " " + (96 + ((k * 53) % 64)) + "l" + (8 + (k % 3) * 5) + " " + ((k % 5) - 2), stroke: "#ead9b8", "stroke-width": 1.8, "stroke-linecap": "round" }));
  const name = String(gear.tag ?? ""), big = Math.min(25, 190 / Math.max(4, name.length));
  return svg("svg", { class: "wall deck-view", viewBox: "0 0 120 256", "aria-hidden": "true" }, svg("clipPath", { id }, svg("path", { d, transform: body })),
    svg("path", { d, transform: body, fill: look.main }),
    svg("g", { "clip-path": "url(#" + id + ")" }, svg("g", { transform: body }, ART[look.graphic]?.draw(look.second)), name && svg("text", { transform: "translate(60 128) rotate(-90)", "text-anchor": "middle", y: big * 0.34, "font-size": big, "font-family": "Shrikhand, serif", fill: readableOn(look.main), stroke: look.main, "stroke-width": 5, "paint-order": "stroke" }, name), svg("g", { transform: body }, scratches)),
    svg("path", { d, transform: body, fill: "none", stroke: INK, "stroke-width": 3, "vector-effect": "non-scaling-stroke" }), truck(front), truck(back),
    svg("g", { "clip-path": "url(#" + id + ")" }, (gear.stickers ?? []).map(sticker)));
}

const FLOOR = 96;
const wheel = (x, r, fill) => svg("g", { class: "wheel" }, svg("circle", { cx: x, cy: FLOOR - r, r, fill, stroke: INK, "stroke-width": 2 }), svg("circle", { cx: x, cy: FLOOR - r, r: r * 0.34, fill: INK }), svg("path", { d: "M" + x + " " + (FLOOR - r * 1.78) + "V" + (FLOOR - r * 1.42) + "M" + x + " " + (FLOOR - r * 0.58) + "V" + (FLOOR - r * 0.22), stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }));
// The side, standing on the lower edge of a box of 160 by 96.
export function sideBits(gear) {
  const look = lookOf(gear);
  if (isBoard(gear)) {
    const r = Math.min(19, gear.wheel * 0.155), lift = { low: 4, mid: 6, high: 9 }[spec(gear, "stand")], pad = spec(gear, "riser") * 0.55, y = FLOOR - 2 * r - lift - pad, half = { skateboard: 54, cruiser: 46, longboard: 70 }[gear.kind], a = 80 - half, b = 80 + half;
    const deck = { skateboard: "M" + a + " " + (y - 10) + "Q" + (a + 10) + " " + y + " " + (a + 22) + " " + y + "H" + (b - 22) + "Q" + (b - 10) + " " + y + " " + b + " " + (y - 10), cruiser: "M" + a + " " + (y - 10) + "Q" + (a + 9) + " " + y + " " + (a + 20) + " " + y + "H" + (b - 12) + "Q" + (b - 5) + " " + y + " " + b + " " + (y - 3), longboard: "M" + a + " " + (y + 1) + "Q80 " + (y - 7) + " " + b + " " + (y + 1) }[gear.kind], at = gear.kind === "longboard" ? [a + 20, b - 20] : [a + 28, b - 26];
    return [at.map((x) => svg("path", { d: "M" + (x - 9) + " " + (y + pad) + "H" + (x + 9) + "L" + (x + 3) + " " + (FLOOR - r) + "H" + (x - 3) + "Z", fill: metal(gear), stroke: INK, "stroke-width": 1.5 })), pad > 0 && at.map((x) => svg("rect", { x: x - 12, y: y + 2, width: 24, height: pad + 2, fill: "#ff5a3c", stroke: INK, "stroke-width": 1.2 })),
      svg("path", { d: deck, fill: "none", stroke: INK, "stroke-width": 10, "stroke-linecap": "round" }), svg("path", { d: deck, fill: "none", stroke: look.main, "stroke-width": 6, "stroke-linecap": "round" }), at.map((x) => wheel(x, r, wheelColour(gear)))];
  }
  if (gear.kind === "inline") {
    const n = spec(gear, "count"), r = Math.min(n === 3 ? 14 : 11, gear.wheel * 0.1), y = FLOOR - 2 * r - 3;
    return [svg("path", { d: "M46 " + y + "H118L112 " + (y + r + 3) + "H52Z", fill: metal(gear), ...ring }), svg("path", { d: "M50 " + (y - 58) + "H82L85 " + (y - 34) + "Q114 " + (y - 30) + " 120 " + (y - 12) + "V" + y + "H46V" + (y - 30) + "Z", fill: look.main, stroke: INK, "stroke-width": 2.5, "stroke-linejoin": "round" }), svg("path", { d: "M48 " + (y - 46) + "H84M48 " + (y - 34) + "H86", stroke: look.second, "stroke-width": 6 }), Array.from({ length: n }, (_, k) => wheel(53 + (k * 60) / (n - 1), r, wheelColour(gear)))];
  }
  return [sideParts(gear), gear.kind === "bike" && spec(gear, "crate") && [svg("path", { d: "M100 -2H134L131 20H103Z", fill: look.second, ...ring }), svg("path", { d: "M101 6H133M102 13H132", stroke: INK, "stroke-width": 1.2 })]];
}
export const thumb = (gear, km) => isBoard(gear) ? deckView(gear, km) : svg("svg", { class: "wall", viewBox: "-6 -80 172 250", "aria-hidden": "true" }, sideBits(gear));

// Rules of thumb that skaters use, not measurements.
export const RISERS = [[0, "None"], [1.5, "1/16”"], [3, "1/8”"], [6, "1/4”"], [12, "1/2”"]];
export function fits(gear) {
  if (!isBoard(gear)) return [];
  const list = [], off = Math.round(((spec(gear, "axle") - spec(gear, "width")) * 25.4) / 2);
  list.push(Math.abs(off) <= 3 ? [true, "Your trucks fit your deck."] : [false, off > 0 ? "Your trucks stick out " + off + " mm on each side." : "Your trucks are " + -off + " mm short on each side."]);
  if (gear.kind !== "longboard") {
    const room = { low: 52, mid: 54, high: 56 }[spec(gear, "stand")] + (gear.kind === "cruiser" ? 4 : 0), needs = (gear.wheel - room) / 1.2, more = RISERS.find(([mm]) => mm >= needs);
    list.push(spec(gear, "riser") >= needs ? [true, "Your wheels have room to turn."] : [false, "Your wheels may rub the deck when you lean (wheel bite). " + (more ? "Try " + more[1] + " risers." : "Try smaller wheels.")]);
  }
  return list;
}

// ---------------------------------------------------------------- rolling over the ground

const GROUNDS = { Asphalt: ["#525b69", 0, 0], Tiles: ["#a69f8f", 46, 2], Bricks: ["#9a5a48", 17, 2.4], Cobbles: ["#7e6b56", 21, 7] };
export function rollStage(gear, ground, rough, still) {
  const [colour, every, deep] = GROUNDS[ground], floor = 104, ride = svg("g", {}, sideBits(gear)), road = svg("g", {});
  let top = "M-60 130V" + floor; if (every) for (let x = -60; x < 400; x += every) top += deep > 5 ? "Q" + (x + every / 2) + " " + (floor - deep) + " " + (x + every) + " " + floor : "H" + (x + every - 2.5) + "l1.2 " + deep + "l1.3 -" + deep; else top += "H400";
  road.append(svg("path", { d: top + "V130H-60Z", fill: colour, stroke: INK, "stroke-width": 2 }));
  const stage = svg("svg", { class: "roll", viewBox: "0 0 320 126", role: "img", "aria-label": gear.name + " on " + ground.toLowerCase() }, road, ride);
  let was = performance.now(), gone = 0; const hop = Math.max(0, rough - 1) * 0.75;
  const move = (now) => { if (stage.isConnected || now - was < 200) { gone += Math.min(0.05, (now - was) / 1000) * 105; was = now; road.setAttribute("transform", "translate(" + -(every ? gone % every : 0) + " 0)"); const t = gone / (every || 30) * 6.283, y = -Math.abs(Math.sin(t / 2)) * hop - Math.abs(Math.sin(t * 1.7)) * hop * 0.4; ride.setAttribute("transform", "translate(80 " + (floor - 96 + y).toFixed(1) + ") rotate(" + (Math.sin(t) * hop * 0.35).toFixed(2) + " 80 90)"); for (const one of ride.querySelectorAll(".wheel")) one.style.transform = "rotate(" + (gone * 4) % 360 + "deg)"; requestAnimationFrame(move); } };
  ride.setAttribute("transform", "translate(80 " + (floor - 96) + ")"); if (!still) requestAnimationFrame(move); return stage;
}

const readAs = (blob) => new Promise((done, stop) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = stop; r.readAsDataURL(blob); });
// A picture of your board to keep or show. It is made on this device.
export async function picture(gear, km) {
  const inside = isBoard(gear) ? deckView(gear, km) : svg("svg", { viewBox: "-10 -20 180 130" }, sideBits(gear)), [w, t] = isBoard(gear) ? [720, 1200] : [1200, 867];
  const font = await fetch("vendor/type/shrikhand.woff2").then((r) => r.blob()).then(readAs);
  inside.setAttribute("xmlns", "http://www.w3.org/2000/svg"); inside.setAttribute("width", w); inside.setAttribute("height", t); inside.prepend(svg("style", {}, "@font-face{font-family:Shrikhand;src:url(" + font + ")}"));
  const image = new Image(); image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(inside)); await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = t; const pen = canvas.getContext("2d"); pen.fillStyle = "#a9bac4"; pen.fillRect(0, 0, w, t); pen.drawImage(image, 0, 40, w, t - 80);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}
export { COLOURS, lookOf };

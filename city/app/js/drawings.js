// Drawings of what you ride. They are made from the real numbers: bigger wheels are drawn bigger,
// wider tyres thicker, and a board you rode a lot has scratches.

import { svg } from "./page.js";

export const INK = "#1d2129";
const METAL = "#a9b0bc", CREAM = "#fff6e0";

// The colour of what you ride is also the colour of the app. "second" is for the drawing on the board.
export const COLOURS = {
  tomato: { label: "Tomato", main: "#e23f22", second: "#ffd08a" },
  cobalt: { label: "Cobalt", main: "#2f55e7", second: "#ff9cc6" },
  canary: { label: "Canary", main: "#ffc52e", second: "#1d2129" },
  mint: { label: "Mint", main: "#19b574", second: "#fff6e0" },
  rose: { label: "Rose", main: "#ff86b8", second: "#c42a1c" },
  plum: { label: "Plum", main: "#7b2d6b", second: "#ffc52e" },
};
const USUAL = { skateboard: ["tomato", "sun"], cruiser: ["mint", "waves"], longboard: ["cobalt", "stripes"],
  inline: ["rose", "plain"], bike: ["cobalt", "plain"], shoes: ["canary", "plain"] };
export const BOARDS = ["skateboard", "cruiser", "longboard"];

export function lookOf(gear) {
  const [colour, graphic] = USUAL[gear.kind];
  return { ...(COLOURS[gear.colour] ?? COLOURS[colour]), colour: COLOURS[gear.colour] ? gear.colour : colour, graphic: gear.graphic ?? graphic };
}

// Black or white, whichever reads best on this colour.
export function readableOn(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => {
    const part = parseInt(hex.slice(k, k + 2), 16) / 255;
    return part <= 0.04 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (light + 0.05) > (light + 0.05) / 0.065 ? "#ffffff" : INK;
}

// ---------------------------------------------------------------- from the side

// Everything is drawn in a box of 160 by 96 and stands on its lower edge.
export const BOX = { width: 160, height: 96 };

const wheel = (x, r, fill = CREAM) => svg("g", { class: "wheel" },
  svg("circle", { cx: x, cy: BOX.height - r, r, fill, stroke: INK, "stroke-width": 2 }),
  svg("circle", { cx: x, cy: BOX.height - r, r: r * 0.32, fill: INK }),
  svg("path", { d: `M${x} ${BOX.height - r * 1.75}V${BOX.height - r * 1.4}`, stroke: INK, "stroke-width": 2, "stroke-linecap": "round" }));

function boardSide(gear, look) {
  const r = Math.min(17, gear.wheel * 0.155), y = BOX.height - 2 * r - 6;
  const half = { skateboard: 54, cruiser: 46, longboard: 70 }[gear.kind], [a, b] = [80 - half, 80 + half];
  const deck = {
    skateboard: `M${a} ${y - 10}Q${a + 10} ${y} ${a + 22} ${y}H${b - 22}Q${b - 10} ${y} ${b} ${y - 10}`,
    cruiser: `M${a} ${y - 10}Q${a + 9} ${y} ${a + 20} ${y}H${b - 12}Q${b - 5} ${y} ${b} ${y - 3}`,
    longboard: `M${a} ${y + 1}Q80 ${y - 7} ${b} ${y + 1}`,
  }[gear.kind];
  const wheels = gear.kind === "longboard" ? [a + 16, b - 16] : [a + 26, b - 24];
  return [
    wheels.map((x) => svg("path", { d: `M${x - 8} ${y}H${x + 8}L${x + 3} ${BOX.height - r}H${x - 3}Z`, fill: METAL, stroke: INK, "stroke-width": 1.5 })),
    svg("path", { d: deck, fill: "none", stroke: INK, "stroke-width": 10, "stroke-linecap": "round" }),
    svg("path", { d: deck, fill: "none", stroke: look.main, "stroke-width": 6, "stroke-linecap": "round" }),
    wheels.map((x) => wheel(x, r, gear.hardness < 88 ? look.second === INK ? "#ff9d5c" : look.second : CREAM)),
  ];
}

function inlineSide(gear, look) {
  const r = Math.min(11, gear.wheel * 0.095);
  const y = BOX.height - 2 * r - 3;
  return [
    svg("path", { d: `M46 ${y}H118L112 ${y + r + 3}H52Z`, fill: METAL, stroke: INK, "stroke-width": 2, "stroke-linejoin": "round" }),
    svg("path", { d: `M50 ${y - 62}H82L85 ${y - 34}Q114 ${y - 30} 120 ${y - 12}V${y}H46V${y - 30}Z`, fill: look.main, stroke: INK, "stroke-width": 2.5, "stroke-linejoin": "round" }),
    svg("path", { d: `M48 ${y - 48}H84M48 ${y - 34}H86`, stroke: look.second, "stroke-width": 6 }),
    [53, 73, 93, 113].map((x) => wheel(x, r)),
  ];
}

function bikeSide(gear, look) {
  const tyre = 2.5 + gear.tyre / 13, r = 25, y = BOX.height - r - tyre / 2;
  const line = (d, colour, width) => svg("path", { d, fill: "none", stroke: colour, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" });
  const frame = `M34 ${y}L60 34L74 ${y}ZM60 34L106 30L74 ${y}M103 20L108 38L126 ${y}`;
  return [
    [34, 126].map((x) => svg("g", { class: "wheel" }, svg("circle", { cx: x, cy: y, r, fill: "none", stroke: INK, "stroke-width": tyre }),
      line(`M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}`, METAL, 1.2), svg("circle", { cx: x, cy: y, r: 3, fill: INK }))),
    line(frame, INK, 7.5), line(frame, look.main, 4.5),
    gear.suspension && line(`M112 ${y - 22}L117 ${y - 14}`, CREAM, 6),
    line("M60 34L57 22M48 21H66", INK, 5), line("M103 20Q104 12 94 13", INK, 4), svg("circle", { cx: 74, cy: y, r: 6, fill: look.second, stroke: INK, "stroke-width": 2 }),
  ];
}

function shoeSide(look) {
  const shoe = (x) => svg("g", { transform: `translate(${x} 0)` },
    svg("path", { d: "M10 40H38L42 60Q66 64 72 82H8Z", fill: look.main, stroke: INK, "stroke-width": 2.5, "stroke-linejoin": "round" }),
    svg("path", { d: "M34 50L42 47M37 58L46 54M44 65L52 60", stroke: CREAM, "stroke-width": 3, "stroke-linecap": "round" }),
    svg("path", { d: "M5 82H75V88Q75 94 69 94H11Q5 94 5 88Z", fill: CREAM, stroke: INK, "stroke-width": 2.5 }));
  return [shoe(6), shoe(72)];
}

export function sideParts(gear) {
  const look = lookOf(gear);
  if (gear.kind === "bike") return bikeSide(gear, look);
  if (gear.kind === "shoes") return shoeSide(look);
  if (gear.kind === "inline") return inlineSide(gear, look);
  return boardSide(gear, look);
}

export const sideView = (gear) => svg("svg", { class: "side", viewBox: "0 0 160 96", "aria-hidden": "true" }, sideParts(gear));

// ---------------------------------------------------------------- on the wall

export const GRAPHICS = {
  plain: { label: "Plain", draw: () => [] },
  sun: { label: "Sun", draw: (c) => [svg("circle", { cx: 50, cy: 126, r: 27, fill: c }),
    Array.from({ length: 12 }, (_, k) => svg("path", { d: "M46 88L50 62L54 88Z", fill: c, transform: `rotate(${k * 30} 50 126)` }))] },
  waves: { label: "Waves", draw: (c) => [80, 104, 128, 152, 176].map((y) =>
    svg("path", { d: `M0 ${y}q12.5 -16 25 0t25 0t25 0t25 0`, fill: "none", stroke: c, "stroke-width": 8 })) },
  stripes: { label: "Stripes", draw: (c) => [svg("path", { d: "M36 0V250M50 0V250M64 0V250", stroke: c, "stroke-width": 6 })] },
  checks: { label: "Checks", draw: (c) => Array.from({ length: 40 }, (_, k) => (Math.floor(k / 5) + k) % 2 === 0
    && svg("rect", { x: 10 + (k % 5) * 16, y: 62 + Math.floor(k / 5) * 16, width: 16, height: 16, fill: c })) },
  bolt: { label: "Bolt", draw: (c) => [svg("path", { d: "M62 58L26 134H48L36 194L76 112H53Z", fill: c })] },
};

const SHAPES = {
  skateboard: "M20 44Q20 6 50 6T80 44V206Q80 244 50 244T20 206Z",
  cruiser: "M22 70Q24 22 50 22T78 70L74 214Q73 226 64 226H36Q27 226 26 214Z",
  longboard: "M50 2Q80 40 80 112Q80 190 50 248Q20 190 20 112Q20 40 50 2Z",
};
let count = 0;

// The underside of a board, or the side of anything that has no underside worth showing.
export function wallView(gear, km = 0) {
  if (!BOARDS.includes(gear.kind)) return svg("svg", { class: "wall", viewBox: "-6 -80 172 250", "aria-hidden": "true" }, sideParts(gear));
  const look = lookOf(gear), id = "deck-" + count++, shape = SHAPES[gear.kind];
  const size = gear.wheel * 0.32, soft = gear.hardness < 88;
  const axle = (y) => svg("g", {},
    svg("rect", { x: 18, y: y - 3, width: 64, height: 6, rx: 3, fill: METAL, stroke: INK, "stroke-width": 1.5 }),
    svg("rect", { x: 39, y: y - 11, width: 22, height: 22, rx: 5, fill: METAL, stroke: INK, "stroke-width": 1.5 }),
    [12, 74].map((x) => svg("rect", { x, y: y - size / 2, width: 14, height: size, rx: soft ? 6 : 3, fill: soft ? "#ff9d5c" : CREAM, stroke: INK, "stroke-width": 2 })));
  const scratches = Array.from({ length: Math.min(16, Math.floor(km / 3)) }, (_, k) => {
    const x = 24 + ((k * 37) % 44), y = 96 + ((k * 53) % 64);
    return svg("path", { d: `M${x} ${y}l${8 + (k % 3) * 5} ${(k % 5) - 2}`, stroke: "#ead9b8", "stroke-width": 1.8, "stroke-linecap": "round" });
  });
  const [front, back] = gear.kind === "longboard" ? [38, 208] : gear.kind === "cruiser" ? [64, 188] : [56, 194];
  return svg("svg", { class: "wall", viewBox: "0 0 100 250", "aria-hidden": "true" },
    svg("clipPath", { id }, svg("path", { d: shape })),
    svg("path", { d: shape, fill: look.main }),
    svg("g", { "clip-path": `url(#${id})` }, GRAPHICS[look.graphic]?.draw(look.second), scratches),
    svg("path", { d: shape, fill: "none", stroke: INK, "stroke-width": 3 }), axle(front), axle(back));
}

// ---------------------------------------------------------------- small signs

const sign = (...parts) => svg("svg", { class: "sign", viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor",
  "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }, parts.map((d) => svg("path", { d })));
export const SIGNS = {
  ramp: () => sign("M3 5V19H21C11 19 5 13 5 5Z"),
  flag: () => sign("M6 21V4H19L15.5 8.5L19 13H6"),
  pin: () => sign("M12 21S5 14.5 5 9.5a7 7 0 0 1 14 0C19 14.5 12 21 12 21Z", "M12 9.5h.01"),
  close: () => sign("M6 6L18 18M18 6L6 18"),
  left: () => sign("M15 5L8 12L15 19"),
  right: () => sign("M9 5L16 12L9 19"),
  heart: () => sign("M12 20S4 14.5 4 9a4.3 4.3 0 0 1 8-2.2A4.3 4.3 0 0 1 20 9C20 14.5 12 20 12 20Z"),
  bulb: () => sign("M9 17H15M10 21H14M9 17C9 14 6 13 6 9.5a6 6 0 0 1 12 0C18 13 15 14 15 17"),
  alert: () => sign("M12 4L21.5 20H2.5Z", "M12 10V14", "M12 17h.01"),
  layers: () => sign("M12 3L21 8L12 13L3 8Z", "M3 13L12 18L21 13"),
  camera: () => sign("M4 8H8L10 5H14L16 8H20V19H4Z", "M12 10a3.2 3.2 0 1 0 .01 0"),
  pocket: () => sign("M5 4H19V14Q19 20 12 21Q5 20 5 14Z", "M5 8H19"),
  car: () => sign("M3 16V12L5 11L7 6H16L19 11L21 12V16H3Z", "M6 16V18.5M18 16V18.5M5 11H19"),
  bike: () => sign("M6 13a4 4 0 1 0 .01 0M18 13a4 4 0 1 0 .01 0", "M6 17L10 8H15L18 17M10 8L13 17H6M8 6H11"),
  lamp: () => sign("M8 21V5Q8 3 10 3H15Q17 3 17 6M14 6H20M15 10L14 13M19 10L20 13M5 21H11"),
  tree: () => sign("M12 21V12M12 15a6 6 0 1 0-.01 0M12 14L15 11"),
  walk: () => sign("M3 19H12V14H21M16 14V9M16 6h.01M14 11H18"),
  swap: () => sign("M8 4V20M8 4L4 8M8 4L12 8M16 20V4M16 20L12 16M16 20L20 16"),
};

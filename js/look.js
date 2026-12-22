// What a street looks like. The best picture first: your own photos, then photos other people made for
// Panoramax, then the ground from above (only with the satellite photo switched on), then a drawing.

import { metresBetween } from "./network.js";
import { make, svg } from "./page.js";
import { aerialTile } from "./map.js";
import { groundOf } from "./roughness.js";

// ---------------------------------------------------------------- photos of the city

let looks = null;                 // { photos: [{ point, when, who, blob, street }] }
const AROUND = 150;               // metres; a photo of the same street further on still tells something

// One file with every photo, once. So nobody can see which street you look at.
export async function loadLooks(id, network) {
  const kept = "looks-" + id, folder = "packs/" + id + "/";
  const cache = await caches.open(kept);
  const about = await fetch(folder + "looks.json", { cache: "no-cache" }).then(async (answer) => {
    if (!answer.ok) throw new Error("answer " + answer.status);
    return answer.json();
  }).catch(async () => (await cache.match("about"))?.json());
  if (!about) return;
  const address = folder + "looks.bin?made=" + encodeURIComponent(about.made);
  let answer = await cache.match(address);
  if (!answer) {
    if (navigator.connection?.saveData) return;            // your phone is set to save data
    answer = await fetch(address);
    if (!answer.ok) throw new Error("the street photos could not be downloaded (" + answer.status + ")");
    for (const old of await cache.keys()) await cache.delete(old);
    await cache.put(address, answer.clone());
    await cache.put("about", new Response(JSON.stringify(about)));
  }
  const all = await answer.blob();
  let from = 0;
  looks = { licence: about.licence, source: about.source, photos: about.photos.map(([lng, lat, when, who, size]) => ({
    point: [lng, lat], when, who: about.makers[who], blob: all.slice(from, from += size, "image/webp"), street: network.nearest([lng, lat], 25)?.street })) };
}

function photosOf(network, street, point) {
  if (!looks) return [];
  const name = network.name(street);
  return looks.photos.map((photo) => ({ ...photo, metres: metresBetween(photo.point, point), same: photo.street === street }))
    .filter((photo) => photo.metres < AROUND * 2 && (photo.same || (name && photo.metres < AROUND && photo.street !== undefined && network.name(photo.street) === name)))
    .sort((a, b) => b.same - a.same || a.metres - b.metres).slice(0, 4);
}

// ---------------------------------------------------------------- the paving, drawn from above

const M = 240;                    // pixels in a metre
const chance = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const pick = (list, n) => list[Math.floor(chance(n) * list.length)];
const REDS = ["#a8503a", "#b65c42", "#984632", "#bd6a4c", "#8b4336", "#ad5a48"], GREYS = ["#b9bab5", "#b1b3af", "#c0c0ba", "#aaada9"];

function block(pen, x, y, w, h, colour, gap = 1.6, round = 2.5) {
  pen.fillStyle = colour;
  pen.beginPath(); pen.roundRect(x + gap, y + gap, w - 2 * gap, h - 2 * gap, round); pen.fill();
}
// Rows of blocks of w by h metres, every other row half a block further.
function rows(pen, width, height, w, h, colours, gap, round) {
  for (let r = 0; r * h * M < height; r++) for (let c = -1; c * w * M < width; c++)
    block(pen, (c + (r % 2) / 2) * w * M, r * h * M, w * M, h * M, pick(colours, r * 31 + c * 7 + 9), gap, round);
}
function herringbone(pen, width, height) {
  const w = 0.1 * M, n = Math.ceil((width + height) / w);
  pen.save(); pen.rotate(Math.PI / 4);
  for (let x = 0; x < n; x++) for (let y = -n; y < n; y++) {
    const k = (((x - y) % 4) + 4) % 4;
    if (k === 0) block(pen, x * w, y * w, 2 * w, w, pick(REDS, x * 71 + y * 13));
    if (k === 3) block(pen, x * w, y * w, w, 2 * w, pick(REDS, x * 71 + y * 13));
  }
  pen.restore();
}
function specks(pen, width, height, many, colours, size) {
  for (let k = 0; k < many; k++) {
    pen.fillStyle = pick(colours, k + 5);
    pen.beginPath(); pen.arc(chance(k * 5 + 1) * width, chance(k * 7 + 2) * height, size * (0.4 + chance(k * 3)), 0, 7); pen.fill();
  }
}
const DRAWN = {
  smooth: ["#6b6f76", (pen, w, h) => specks(pen, w, h, 4200, ["#8b8f95", "#4c5057", "#a3a6a8", "#565a61"], 1.5)],
  slabs: ["#8a8c87", (pen, w, h) => rows(pen, w, h, 1, 0.6, GREYS, 2, 2)],
  tiles: ["#83857f", (pen, w, h) => rows(pen, w, h, 0.3, 0.3, GREYS, 1.5, 2)],
  blocks: ["#6f716d", (pen, w, h) => rows(pen, w, h, 0.21, 0.105, GREYS, 1.6, 3)],
  bricks: ["#5d3a30", herringbone],
  cobbles: ["#4d4b46", (pen, w, h) => rows(pen, w, h, 0.17, 0.13, ["#8d8a83", "#7b7973", "#9b978f", "#6f6d69"], 2.5, 10)],
  wood: ["#4a3323", (pen, w, h) => rows(pen, w, h, 3, 0.14, ["#a47a50", "#b1875b", "#977048"], 2, 1)],
  loose: ["#c4a571", (pen, w, h) => specks(pen, w, h, 2600, ["#a98a58", "#d8bd8c", "#b59763", "#8f7447"], 3.4)],
  grass: ["#6fa35a", (pen, w, h) => specks(pen, w, h, 3200, ["#5b9047", "#86b870", "#4c7d3b", "#98c582"], 3)],
};
const drawingOf = (paving) => ({ concrete_slabs: "slabs", tiles: "tiles", decorative: "tiles", blocks: "blocks", concrete_blocks: "blocks", bricks: "bricks",
  cobbles: "cobbles", rough_cobbles: "cobbles", wood: "wood", grass: "grass", grass_pavers: "grass", metal: null }[paving]
  ?? { smooth: "smooth", loose: "loose" }[groundOf(paving)]);

function draw(paving) {
  const canvas = make("canvas", { width: 780, height: 460, role: "img", "aria-label": "Drawing of " + paving.replaceAll("_", " ") });
  const [ground, on] = DRAWN[drawingOf(paving)], pen = canvas.getContext("2d");
  pen.fillStyle = ground; pen.fillRect(0, 0, 780, 460);
  on(pen, 780, 460);
  return canvas;
}

// ---------------------------------------------------------------- the ground from above

function above(point, line) {
  const zoom = 19, size = 256, n = 2 ** zoom;
  const tile = ([lng, degrees]) => {
    const lat = (degrees * Math.PI) / 180;
    return [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n];
  };
  const [x, y] = tile(point);
  const box = make("div", { class: "above", role: "img", "aria-label": "Aerial photo" });
  for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) {
    const [tx, ty] = [Math.floor(x) + a, Math.floor(y) + b];
    box.append(make("img", { alt: "", src: aerialTile(zoom, tx, ty), style: "left:calc(50% + " + ((tx - x) * size).toFixed(1) + "px);top:calc(50% + " + ((ty - y) * size).toFixed(1) + "px)" }));
  }
  // Which of all this is the street.
  const path = line.map((at) => tile(at)).map(([a, b]) => ((a - x) * size).toFixed(1) + " " + ((b - y) * size).toFixed(1)).join("L");
  box.append(svg("svg", { viewBox: "-200 -118 400 236" }, svg("path", { d: "M" + path, fill: "none", stroke: "#ffc52e", "stroke-width": 3, "stroke-dasharray": "2 8", "stroke-linecap": "round" })));
  return box;
}

// ---------------------------------------------------------------- one after the other

function picture(blob, alt) {
  const image = make("img", { alt });
  image.onload = () => URL.revokeObjectURL(image.src);
  image.src = URL.createObjectURL(blob);
  return image;
}
const year = (when) => String(when).slice(0, 4);

// What there is to see here, best first: [{ show() gives the element, says }]
export function sights({ network, street, point, paving, spots, satellite }) {
  const name = network.name(street) ?? "this street";
  return [
    ...spots.filter((spot) => spot.photo).sort((a, b) => b.added - a.added).map((spot) => ({ show: () => picture(spot.photo, "Your photo of " + name), says: "Your photo, " + new Date(spot.added).getFullYear() })),
    ...photosOf(network, street, point).map((photo) => ({ show: () => picture(photo.blob, "Photo of " + name),
      says: "Photo " + photo.who + ", " + year(photo.when) + ", " + looks.source + ", " + looks.licence + (photo.same ? "" : ". " + Math.round(photo.metres / 10) * 10 + " m from here") })),
    ...(satellite ? [{ show: () => above(point, network.line(street)), says: "Beeldmateriaal Nederland, CC BY 4.0" }] : []),
    ...(paving && drawingOf(paving) ? [{ show: () => draw(paving), says: "Drawing of " + paving.replaceAll("_", " ") + ", no photo" }] : []),
  ];
}

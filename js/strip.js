// The street strip: a street seen from the side, with your ride standing on it. With a route it is
// that route unrolled from start to end: the bumps are the roughness as your wheels feel it, the
// colour of the ground is the paving, and trees and cars stand where the route has them.

import { INK, sideParts } from "./drawings.js";
import { make, svg } from "./page.js";

const STEP = 3, EDGE = 40;               // pixels: between two points of the ground, and free at both ends
export const GROUND = { smooth: "#7d879a", bricks: "#d4633f", loose: "#dcb262", unknown: "#565d6b" };
const FLAT = [{ metres: 1, rough: 1, traffic: 0, green: 0, ground: "smooth" }];

// Always the same "random" number for the same place, so a street keeps its bumps.
const chance = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const bump = (rough, n) => chance(n) * Math.max(0, rough - 1.5) * 1.05;

const tree = (x, y, size) => svg("g", { transform: `translate(${x} ${y}) scale(${size})` },
  svg("path", { d: "M0 2V-16", stroke: "#7a4c2e", "stroke-width": 4 }),
  svg("circle", { cx: 0, cy: -24, r: 12, fill: "#2e9e60" }), svg("circle", { cx: 5, cy: -28, r: 6, fill: "#55bf7f" }));
const car = (x, y, colour) => svg("g", { transform: `translate(${x} ${y})` },
  svg("path", { d: "M-17 -4V-11Q-17 -13 -14 -13H-10L-6 -20H7L12 -13Q17 -12 17 -8V-4Z", fill: colour, stroke: INK, "stroke-width": 1.5 }),
  svg("path", { d: "M-7 -13L-4 -18H0V-13ZM2 -13V-18H6L9 -13Z", fill: "#dff1ff" }),
  svg("circle", { cx: -9, cy: -4, r: 4, fill: INK }), svg("circle", { cx: 9, cy: -4, r: 4, fill: INK }));

// Draws the ground and what stands along it; returns the height of the ground at every step.
function street(target, segments, width, height, base, edge) {
  const total = segments.reduce((sum, one) => sum + one.metres, 0) || 1;
  const at = (x) => {
    let left = Math.max(0, Math.min(1, (x - edge) / Math.max(1, width - 2 * edge))) * total;
    return segments.find((one) => (left -= one.metres) <= 0) ?? segments.at(-1);
  };
  const heights = [], runs = [], scenery = [];
  for (let k = 0; k * STEP <= width + STEP; k++) {
    const here = at(k * STEP), y = base - bump(here.rough, k);
    heights.push(y);
    if (runs.at(-1)?.ground !== here.ground) {
      runs.at(-1)?.points.push([k * STEP, y]);
      runs.push({ ground: here.ground, points: [] });
    }
    runs.at(-1).points.push([k * STEP, y]);
  }
  for (let x = 14, k = 0; x < width; x += 19, k++) {
    const here = at(x);
    if (here.green >= 0.3 && chance(k + 40) < here.green) scenery.push(tree(x, base, 0.7 + chance(k) * 0.4));
    else if (here.traffic > 0.35 && k % 2 === 0 && chance(k + 90) < here.traffic) scenery.push(car(x, base, ["#ffffff", "#f4a259", "#8fb8de"][k % 3]));
  }
  target.append(...scenery, ...runs.map(({ ground, points }) => svg("path", { fill: GROUND[ground],
    d: "M" + points.map(([x, y]) => x + " " + y.toFixed(1)).join("L") + `L${points.at(-1)[0]} ${height}L${points[0][0]} ${height}Z` })));
  return heights;
}

// A small piece of street, as a picture.
export function sample(about, width = 100, height = 48) {
  const picture = svg("svg", { class: "sample", viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });
  street(picture, [{ ...FLAT[0], ...about }], width, height, height - 12, 0);
  return picture;
}

export class Strip {
  // onMove(part) is called when you drag your ride along the route: 0 is the start, 1 the end.
  constructor(host, onMove) {
    this.host = host;
    this.onMove = onMove;
    this.part = 0.5;
    this.picture = svg("svg", { "aria-hidden": "true" });
    this.range = make("input", { type: "range", class: "scrub", min: 0, max: 1000, "aria-label": "Move along the route",
      oninput: () => { this.stop(); this.place(this.range.value / 1000); this.onMove(this.part); } });
    host.append(this.picture, this.range);
    new ResizeObserver(() => this.draw()).observe(host);
  }

  // segments: null for just your ride on a plain street.
  show({ gear, segments = null, part = 0.5, drag = false }) {
    this.stop();
    Object.assign(this, { gear, segments, part });
    this.range.hidden = !drag;
    this.host.classList.toggle("scene", Boolean(segments));
    this.draw();
  }

  draw() {
    const width = this.host.clientWidth, height = this.host.clientHeight;
    if (!this.gear || !width || !height) return;
    this.width = width;
    this.scale = this.segments ? 0.5 : 1.25;
    this.picture.setAttribute("viewBox", `0 0 ${width} ${height}`);
    this.picture.replaceChildren();
    this.heights = street(this.picture, this.segments ?? FLAT, width, height, height - 10, EDGE);
    this.rider = svg("g", { class: "rider" }, svg("g", { transform: "translate(-80 -96)" }, sideParts(this.gear)));
    this.picture.append(this.rider);
    this.place(this.part);
  }

  place(part) {
    this.part = Math.max(0, Math.min(1, part));
    this.range.value = Math.round(this.part * 1000);
    if (!this.rider) return;
    const x = EDGE + this.part * (this.width - 2 * EDGE), reach = 32 * this.scale;
    const height = (at) => this.heights[Math.max(0, Math.min(this.heights.length - 1, Math.round(at / STEP)))];
    const [back, front] = [height(x - reach), height(x + reach)];
    const tilt = (Math.atan2(front - back, 2 * reach) * 180) / Math.PI;
    this.rider.setAttribute("transform", `translate(${x.toFixed(1)} ${((back + front) / 2 + 1).toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${this.scale})`);
  }

  // Rolls along the whole route once, to show what it is like.
  play(milliseconds = 2600) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const started = performance.now();
    const next = (now) => {
      const done = Math.min(1, (now - started) / milliseconds);
      this.place(done < 0.5 ? 2 * done * done : 1 - 2 * (1 - done) ** 2);
      this.onMove(this.part, true);
      if (done < 1) this.frame = requestAnimationFrame(next);
    };
    this.frame = requestAnimationFrame(next);
  }

  stop() { cancelAnimationFrame(this.frame); }
}

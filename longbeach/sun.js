// The sun you can drag: along its real line for this day and this place, low and short in December, tall and wide in June.
// Under it the day itself, which you drag sideways through the year. No clock in here: time.js says what is shown and hears what you do.
import * as clock from "./clock.js";

const NS = "http://www.w3.org/2000/svg", WIDE = 344, PAD = 13, HIGH = 116, LAND = 84, TOP = 16, STEPS = 96, { clockSays } = clock;
const svg = (name, about = {}, ...inside) => { const one = document.createElementNS(NS, name); for (const [k, v] of Object.entries(about)) one.setAttribute(k, v); one.append(...inside); return one; };
const xOf = (m) => PAD + (m / 1440) * (WIDE - 2 * PAD), words = (d, about) => d.toLocaleDateString("en-GB", about), dayKey = (d) => d.getFullYear() + "/" + d.getMonth() + "/" + d.getDate(), later = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const nth = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 86400000), daysIn = (y) => (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365);
const span = (m) => { const all = Math.round(m); return Math.floor(all / 60) + " h " + String(all % 60).padStart(2, "0"); };

// The real moment for a time on the clock of that day. Only on the two days a year when the clock changes every step is looked up.
function dayOf(d) { const at = (m) => clock.momentOf(d.getFullYear(), d.getMonth(), d.getDate(), m), start = at(0), plain = at(1439) - start === 1439 * 60000; return { at: (m) => (plain ? start + m * 60000 : at(m)), key: dayKey(d) }; }
const noonHeight = (d) => { const day = dayOf(d); let top = -90; for (let m = 660; m <= 840; m += 12) top = Math.max(top, clock.sunAt(day.at(m))[0]); return top; };
// The longest and the shortest day of a year, looked up around the 21st.
const turns = new Map(); export function turnsOf(y) { if (!turns.has(y)) { const most = (month, sign) => Array.from({ length: 7 }, (_, k) => new Date(y, month, 18 + k)).map((d) => [sign * clock.sunAt(clock.momentOf(y, month, d.getDate(), 720))[0], d]).map(([, d]) => [sign * leanOf(d), d]).sort((a, b) => b[0] - a[0])[0][1]; turns.set(y, { long: most(5, 1), short: most(11, -1) }); } return turns.get(y); }
// How far north the sun stands that day.
function leanOf(d) { const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) / 86400000 + 2440587.5 - 2451545, g = ((357.529 + 0.98560028 * t) * Math.PI) / 180, l = ((280.459 + 0.98564736 * t + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI) / 180; return Math.sin(l); }

const SKY = [[-18, "0b1026", "1b2348"], [-9, "161d47", "3f3f78"], [-3, "33427f", "c77f86"], [0, "5272b4", "ff9f6b"], [6, "70aee3", "ffd7a1"], [18, "58a7e6", "c3e4f6"], [60, "3b95e2", "a5d6f4"]];
const rgb = (hex) => [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16)), between = (a, b, t) => "rgb(" + rgb(a).map((v, k) => Math.round(v + (rgb(b)[k] - v) * t)).join() + ")";
function skyAt(high) { let k = 1; while (k < SKY.length - 1 && SKY[k][0] < high) k++; const [a, b] = [SKY[k - 1], SKY[k]], t = Math.max(0, Math.min(1, (high - a[0]) / (b[0] - a[0]))); return [between(a[1], b[1], t), between(a[2], b[2], t)]; }

// ui: { h, grab(), drag(day, minutes), dragDay(day), rest(), calendar(), arrives(), marks(day) }   marks: [{ m, colour }], what is planned that day
export function makeSun(ui) {
  const { h } = ui, tall = (LAND - TOP) / noonHeight(turnsOf(new Date().getFullYear()).long), yOf = (high) => (high >= 0 ? LAND - high * tall : LAND + 25 * (1 - Math.exp((high * tall) / 25)));
  const top = svg("stop", { offset: 0 }), low = svg("stop", { offset: 1 }), day1 = svg("path", { class: "way" }), night = svg("path", { class: "way under" }), stars = svg("g", { class: "stars" }, ...Array.from({ length: 22 }, (_, k) => svg("circle", { cx: 8 + (((Math.sin(k * 12.99 + 1) * 43758.5) % 1) + 1) % 1 * (WIDE - 16), cy: 6 + (((Math.sin(k * 78.2 + 2) * 24634.6) % 1) + 1) % 1 * 60, r: k % 4 ? 0.8 : 1.3 })));
  const glow = svg("circle", { r: 26, class: "glow" }), disc = svg("circle", { r: 11.5, class: "disc" }), moon = svg("path", { d: "M3.500-10.500a11 11 0 1 0 0 21a8.800 8.800 0 1 1 0-21z", class: "moon" }), orb = svg("g", { class: "orb" }, glow, disc, moon), hit = svg("circle", { r: 24, fill: "transparent" });
  const dots = [0, 1].map(() => svg("circle", { r: 3.5, cy: LAND, class: "edge" })), says = [0, 1].map(() => svg("text", { y: LAND + 20, class: "at" })), there = svg("g", { class: "there" }, svg("circle", { r: 5 }), svg("text", { y: -11 }));
  const mine = svg("g", { class: "mine" }), id = "sky" + Math.round(Math.random() * 1e6), sky = svg("svg", { viewBox: "0 0 " + WIDE + " " + HIGH, class: "sky", "aria-hidden": "true" }, svg("defs", {}, svg("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, top, low)), svg("rect", { width: WIDE, height: LAND, fill: "url(#" + id + ")" }), stars, svg("rect", { y: LAND, width: WIDE, height: HIGH - LAND, class: "land" }), night, day1, svg("path", { d: "M0 " + LAND + "H" + WIDE, class: "level" }), ...[360, 720, 1080].map((m) => svg("path", { d: "M" + xOf(m) + " " + LAND + "v5", class: "level" })), ...dots, ...says, mine, there, orb, hit);
  const input = h("input", { type: "range", class: "hidden", min: 0, max: 1439, step: 1, "aria-label": "Time of the day" }), dial = h("div", { class: "dial" }, sky, input);
  const date = h("b", {}), sun = h("small", {}), knob = h("i", { class: "knob" }), marks = [["long", "longest day"], ["short", "shortest day"], ["today", "today"]].map(([key, name]) => [key, h("i", { class: "mark " + key, title: name })]), track = h("div", { class: "track", "aria-hidden": "true" }, marks.map(([, one]) => one), knob);
  const slide = h("div", { class: "whichday", role: "slider", tabindex: 0, "aria-label": "Day of the year", "aria-valuemin": 1, "aria-valuemax": 366 }, date, sun, track), arrow = (n, sign, name) => h("button", { type: "button", "aria-label": name, onclick: () => { ui.grab(); ui.dragDay(later(shown.day, n)); ui.rest(); } }, sign);
  const root = h("div", { class: "sun" }, dial), dates = h("div", { class: "date" }, arrow(-1, "‹", "The day before"), slide, arrow(1, "›", "The next day"));

  let shown = { day: new Date(), m: 720 }, drawn = "", marked = "", ways = null, one = null;
  function show(day, m) {
    shown = { day, m }; const key = dayKey(day);
    if (key !== drawn) {
      drawn = key; ways = dayOf(day); const { up, down, long } = clock.sunTimes(day), pts = Array.from({ length: STEPS + 1 }, (_, k) => { const min = Math.min(1439, (k / STEPS) * 1440); return [xOf((k / STEPS) * 1440), yOf(clock.sunAt(ways.at(min))[0])]; }), line = "M" + pts.map(([x, y]) => x.toFixed(1) + " " + y.toFixed(1)).join("L");
      day1.setAttribute("d", line); night.setAttribute("d", line); [up, down].forEach((at, k) => { const none = at === null; dots[k].style.display = says[k].style.display = none ? "none" : ""; if (none) return; const x = xOf(at); dots[k].setAttribute("cx", x); says[k].setAttribute("x", x + (k ? -3 : 3)); says[k].style.textAnchor = k ? "end" : "start"; says[k].textContent = clockSays(at); });
      const now = clock.cityTime(Date.now()), y = day.getFullYear(), all = daysIn(y), turn = turnsOf(y), name = key === dayKey(turn.long) ? "the longest day" : key === dayKey(turn.short) ? "the shortest day" : key === dayKey(now) ? "today" : "";
      date.textContent = words(day, { day: "numeric", month: "long", ...(y === now.getFullYear() ? {} : { year: "numeric" }) }); sun.textContent = [long === null ? "" : span(long) + " of sun", name].filter(Boolean).join(" · "); knob.style.left = (nth(day) / (all - 1)) * 100 + "%";
      for (const [which, mark] of marks) { const d = which === "today" ? now : turn[which]; mark.hidden = d.getFullYear() !== y; mark.style.left = (nth(d) / (all - 1)) * 100 + "%"; } slide.setAttribute("aria-valuenow", nth(day) + 1); slide.setAttribute("aria-valuetext", words(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + ", " + sun.textContent);
    }
    const plans = ui.marks(day), sign = key + plans.map((one) => one.m + one.colour).join(); if (sign !== marked) { marked = sign; mine.replaceChildren(...plans.map((one) => svg("circle", { r: 5, cx: xOf(one.m), cy: yOf(clock.sunAt(ways.at(one.m))[0]), fill: one.colour }))); }
    const high = clock.sunAt(ways.at(Math.min(1439.9, m)))[0], up1 = high > -1.6, [a, b] = skyAt(high), low1 = Math.max(0, Math.min(1, high / 14)), at = "translate(" + xOf(m).toFixed(1) + " " + yOf(high).toFixed(1) + ")";
    top.setAttribute("stop-color", a); low.setAttribute("stop-color", b); orb.setAttribute("transform", at); hit.setAttribute("transform", at); disc.style.fill = between("ff7a3c", "ffd84a", low1); orb.classList.toggle("dark", !up1); stars.style.opacity = Math.max(0, Math.min(1, (-high - 3) / 9)); root.classList.toggle("night", high < -3);
    if (+input.value !== Math.floor(m)) input.value = Math.floor(m); input.setAttribute("aria-valuetext", clockSays(m) + (up1 ? ", the sun is up" : ", the sun is down"));
    const goal = ui.arrives(); there.style.display = goal && dayKey(goal) === key ? "" : "none"; if (there.style.display === "") { const g = goal.getHours() * 60 + goal.getMinutes(), x = xOf(g); there.setAttribute("transform", "translate(" + x.toFixed(1) + " " + yOf(clock.sunAt(ways.at(g))[0]).toFixed(1) + ")"); const text = there.lastChild; text.textContent = "there " + clockSays(g); text.setAttribute("text-anchor", x > WIDE - 60 ? "end" : x < 60 ? "start" : "middle"); text.setAttribute("y", Math.abs(g - m) < 130 ? -19 : -11); }
  }

  // The sun goes where your finger goes, and past midnight it is the next day.
  const put = (m) => { let { day } = shown; while (m >= 1440) { m -= 1440; day = later(day, 1); } while (m < 0) { m += 1440; day = later(day, -1); } ui.drag(day, m); };
  const scale = () => 1440 / ((sky.getBoundingClientRect().width || WIDE) * ((WIDE - 2 * PAD) / WIDE));
  sky.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); input.focus({ preventScroll: true }); sky.setPointerCapture(e.pointerId); ui.grab(); const box = sky.getBoundingClientRect(), k = WIDE / box.width, high = clock.sunAt(ways.at(shown.m))[0], near = Math.hypot((e.clientX - box.left) * k - xOf(shown.m), (e.clientY - box.top) * k - yOf(high)) < 30; one = { id: e.pointerId, x: e.clientX, m: shown.m }; root.classList.add("held"); if (!near) { one.m = Math.max(0, Math.min(1439, (((e.clientX - box.left) * k - PAD) / (WIDE - 2 * PAD)) * 1440)); put(one.m); } };
  sky.onpointermove = (e) => { if (!one || one.day || e.pointerId !== one.id) return; const m = shown.m + (e.clientX - one.x) * scale(); one.x = e.clientX; put(m); };
  sky.onpointerup = sky.onpointercancel = () => { if (!one) return; one = null; root.classList.remove("held"); ui.rest(); };
  input.oninput = () => { ui.grab(); ui.drag(shown.day, +input.value); }; input.onchange = () => ui.rest();
  input.onkeydown = (e) => { const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -60, PageUp: 60 }[e.key], end = { Home: 0, End: 1439 }[e.key]; if (!step && end === undefined) return; e.preventDefault(); ui.grab(); if (step) put(Math.floor(shown.m) + step); else ui.drag(shown.day, end); };

  // Sideways through the year: the width of the line is a whole year. At today and at the longest and the shortest day it holds on for a moment.
  let slid = null; const HOLD = 9;
  slide.onpointerdown = (e) => { if (e.button) return; slide.setPointerCapture(e.pointerId); slid = { id: e.pointerId, x: e.clientX, from: e.clientX, day: shown.day, moved: false, rest: 0, hold: 0 }; };
  slide.onpointermove = (e) => {
    if (!slid || e.pointerId !== slid.id) return; if (!slid.moved) { if (Math.abs(e.clientX - slid.from) < 5) return; slid.moved = true; slid.x = e.clientX; root.classList.add("sliding"); ui.grab(); return; }
    let dx = e.clientX - slid.x; slid.x = e.clientX; if (slid.hold) { const left = Math.max(0, slid.hold - Math.abs(dx)); dx = Math.sign(dx) * Math.max(0, Math.abs(dx) - slid.hold); slid.hold = left; if (!dx) return; }
    slid.rest += (dx * 365) / (track.getBoundingClientRect().width || 200); let n = Math.trunc(slid.rest); if (!n) return; slid.rest -= n; const way = Math.sign(n), fast = Math.abs(dx) > 14, now = dayKey(clock.cityTime(Date.now()));
    let day = slid.day; for (; n; n -= way) { day = later(day, way); const turn = turnsOf(day.getFullYear()), key = dayKey(day); if (!fast && (key === now || key === dayKey(turn.long) || key === dayKey(turn.short))) { slid.rest = 0; slid.hold = HOLD; navigator.vibrate?.(6); break; } } slid.day = day; ui.dragDay(day);
  };
  let tapped = false; slide.onpointerup = () => { const was = slid; slid = null; root.classList.remove("sliding"); if (!was) return; if (was.moved) ui.rest(); else tapped = true; }; slide.onclick = () => { if (tapped) { tapped = false; ui.calendar(); } }; slide.onpointercancel = () => { slid = null; root.classList.remove("sliding"); ui.rest(); };
  for (const one of [input, slide]) one.onkeyup = (e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) ui.rest(); };
  slide.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return ui.calendar(); } const n = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key]; if (!n) return; e.preventDefault(); ui.grab(); ui.dragDay(later(shown.day, n)); };
  return { root, dates, slide, input, show, get shown() { return shown; }, get held() { return !!(one || slid?.moved); } };
}

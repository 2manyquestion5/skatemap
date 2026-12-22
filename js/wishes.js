// How you like to ride: three pictures for skating, and every detail for who wants it.

import { sample } from "./strip.js";
import { fill, make } from "./page.js";
import { NEVERS, SKATE_LEVELS, SLIDERS, firstPreferences } from "./preferences.js";
import { distance, sameRoute } from "./routes.js";

const strengthWord = (value, noPrefer) => (value === 0 ? "Don't mind" : (Math.abs(value) >= 7 ? "Strongly " : Math.abs(value) >= 4 ? "" : "Slightly ")
  + (value < 0 ? "avoid" : noPrefer ? "" : "prefer")).replace(/^./, (letter) => letter.toUpperCase());
const groundWord = (value) => (value <= 1.5 ? "Very smooth" : value <= 3.5 ? "Smooth" : value <= 5.5 ? "Medium rough" : value <= 7.5 ? "Rough" : "Very rough");
const PICTURES = {
  beginner: { green: 0.9, rough: 1 },
  comfortable: { green: 0.4, traffic: 0.5, rough: 2.5 },
  experienced: { traffic: 1, rough: 3.5 },
};

let stripRun = 0;

export function showWishes(element, app) {
  const { mode } = app, prefs = app.prefs[mode];
  const suits = (one) => one.modes.includes(mode);
  const edited = () => { delete app.prefs[app.mode].level; app.preferencesChanged(); };

  // Where does this slider change the route? Every setting is tried, and settings that give the
  // same route get the same letter.
  async function showStrip(whatIf, cells, { low, high, set, chosen, choose }) {
    const run = ++stripRun;
    if (!app.tryRoute()) { whatIf.hidden = true; return; }
    const step = (high - low) / 10, found = [], buttons = [];
    for (let value = low; value <= high; value += step) {
      set(value);
      const yours = app.tryRoute();
      set(chosen);
      if (yours && !found.some((one) => sameRoute(one, yours))) found.push(yours);
      const letter = yours ? String.fromCharCode(65 + found.findIndex((one) => sameRoute(one, yours))) : "–";
      buttons.push(make("button", { "aria-pressed": String(Math.abs(value - chosen) < step / 2), title: yours ? "Route " + letter + ": " + distance(yours.metres) : "No route",
        onclick: () => choose(value) }, letter));
      await new Promise((resolve) => setTimeout(resolve));       // let the page breathe
      if (run !== stripRun) return;
    }
    whatIf.hidden = false;
    fill(cells, buttons);
  }

  function slider({ label, help, low, high, value, word, strip, set }) {
    const output = make("output", {}, word(value));
    const cells = make("div", { class: "letters" });
    const whatIf = make("div", { hidden: true }, cells, make("small", {}, "Each letter is another route, from the lowest to the highest setting."));
    const input = make("input", { type: "range", min: low, max: high, step: 1, value, "aria-label": label,
      oninput: () => { output.textContent = word(Number(input.value)); },
      onchange: () => { choose(Number(input.value)); } });
    const choose = (chosen) => {
      input.value = chosen;
      output.textContent = word(chosen);
      set(chosen);
      for (const button of element.querySelectorAll("[data-level]")) button.setAttribute("aria-pressed", "false");
      edited();
      if (strip) showStrip(whatIf, cells, { low, high, set, chosen, choose });
    };
    return make("div", { class: "slider" }, make("label", {}, make("span", {}, label), output), input, help && make("small", {}, help), strip && whatIf);
  }
  const tick = (label, checked, set, help) => make("label", { class: "check" }, make("input", { type: "checkbox", checked,
    onchange: (event) => { set(event.target.checked); edited(); } }), make("span", {}, label, help && make("small", {}, " " + help)));

  const levels = mode === "skate" && make("div", { class: "levels", role: "group", "aria-label": "How well do you skate?" },
    Object.entries(SKATE_LEVELS).map(([id, level]) => make("button", { "data-level": id, "aria-pressed": String(prefs.level === id), onclick: () => {
      app.prefs.skate = firstPreferences("skate", id);
      app.preferencesChanged();
      showWishes(element, app);
    } }, sample(PICTURES[id]), make("b", {}, level.label), make("small", {}, level.about))));

  fill(element, levels, make("details", { open: element.querySelector("details")?.open || !levels }, make("summary", {}, "Set every detail"),
    slider({ label: "Longest detour", low: 0, high: 100, value: prefs.detour, word: (value) => "Up to " + value + "% longer", set: (value) => { prefs.detour = value; } }),
    SLIDERS.filter(suits).map(({ id, label, help, noPrefer }) => slider({ label, help, low: -10, high: noPrefer ? 0 : 10, value: prefs.sliders[id], strip: true,
      word: (value) => strengthWord(value, noPrefer), set: (value) => { prefs.sliders[id] = value; } })),
    slider({ label: "Ground you like best", low: 0, high: 10, value: prefs.ground.target, word: groundWord, strip: true, set: (value) => { prefs.ground.target = value; } }),
    slider({ label: "How much the ground matters", low: 0, high: 10, value: prefs.ground.matters, strip: true, word: (value) => (value === 0 ? "Not at all" : value <= 3 ? "A little" : value <= 7 ? "Quite" : "A lot"),
      set: (value) => { prefs.ground.matters = value; } }),
    make("h3", {}, "Never"),
    NEVERS.filter(suits).map(({ id, label, help }) => tick(label, prefs.never[id], (on) => { prefs.never[id] = on; }, help)),
    slider({ label: "Never rougher than", low: 4, high: 10, value: prefs.limit, word: (value) => (value >= 10 ? "No limit" : value + " of 10, on your gear"), set: (value) => { prefs.limit = value; } }),
    make("p", { class: "quiet" }, "Close to your start and end these count as \"rather not\", so you can always leave home.")));
}

// The kinds of things that happen in a city, and which of them you want to see. One choice for the lists, the month, the day and the map.
// What you switch off stays off: atlas-kinds-off, a list of the names below. Nothing else changes: a closed street on your route still warns you.
import * as store from "./app/js/store.js";

export const KINDS = {
  yours: ["Yours", "#2a2cff", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500"],
  volunteering: ["Volunteering", "#168a43", "M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"],
  market: ["Markets", "#c25e00", "M4 9.500 5.500 5h13L20 9.500M4 9.500h16M5.500 9.500V19h13V9.500M9.500 19v-5h5v5"],
  culture: ["Music and culture", "#a02bd6", "M9 17.500V6l10-2v11.500M9 17.500a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 15.500a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z"],
  sport: ["Sports", "#0a7f92", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3.500 3.500 3.500 14.500 0 18M12 3c-3.500 3.500-3.500 14.500 0 18"],
  library: ["Library and classes", "#3d5a99", "M12 7c-2-1.500-4.500-2-8-2v13c3.500 0 6 .500 8 2 2-1.500 4.500-2 8-2V5c-3.500 0-6 .500-8 2zM12 7v13"],
  meetings: ["City meetings", "#b0255f", "M12 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM5.500 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18.500 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM3 17h18M5 17v4M19 17v4M7.500 14c.800-2 2.500-3 4.500-3s3.700 1 4.500 3"],
  closures: ["Road closures", "#d2321f", "M4 8h16v6H4zM7 14v6M17 14v6M8 14l4-6M14 14l4-6"],
  building: ["Building and parks", "#80602c", "M5 20h14M8 20V5h9M8 8h12v3M17 5l3 3M12 20v-6h4v6"],
  other: ["Other", "#5d6675", "M12 6v.01M12 11v7"],
};
export const colourOf = (kind) => (KINDS[kind] ?? KINDS.other)[1], nameOf = (kind) => (KINDS[kind] ?? KINDS.other)[0];
await store.ready();
const FIRST = ["closures", "building"], kept = store.read("atlas-kinds-off", FIRST); let off = new Set((Array.isArray(kept) ? kept : FIRST).filter((one) => KINDS[one]));
const put = (list) => { off = new Set(list); store.keep("atlas-kinds-off", [...off]); };
export const isOn = (kind) => !off.has(kind), only = (kind) => put(Object.keys(KINDS).filter((one) => one !== kind)), all = () => put([]), isOnly = (kind) => isOn(kind) && Object.keys(KINDS).every((one) => one === kind || off.has(one));
export const turn = (kind) => { if (off.has(kind)) off.delete(kind); else off.add(kind); put([...off]); };
// Something of yours counts as yours, and also as what it is.
export const shows = (one) => (one.mine && isOn("yours")) || isOn(one.kind ?? "other");

// The switches. counts: how many there are of each kind, or null when nobody tells us about that kind here.
export function part({ h, S, render }, page, counts, begin) {
  const list = Object.keys(KINDS).filter((kind) => !["other", "library", "meetings"].includes(kind) || counts[kind]), hidden = list.filter((kind) => !isOn(kind)).length, open = page.kinds ?? begin, act = (what) => () => { page.kinds = true; what(); render(); };
  return h("section", { class: "kinds" }, h("button", { type: "button", class: "sum", "aria-expanded": String(open), onclick: () => { page.kinds = !open; render(); } }, h("span", { class: "dots" }, list.filter(isOn).map((kind) => h("u", { style: "background:" + colourOf(kind) }))), h("b", {}, "What you see"), h("small", {}, hidden ? hidden + (hidden === 1 ? " kind hidden" : " kinds hidden") : "Everything"), h("i", {}, open ? "−" : "+")),
    open ? h("div", { class: "list" }, list.map((kind) => h("div", { class: "kind", style: "--c:" + colourOf(kind) }, h("button", { type: "button", role: "switch", "aria-checked": String(isOn(kind)), onclick: act(() => turn(kind)) }, S(KINDS[kind][2]), h("span", {}, nameOf(kind), h("small", {}, counts[kind] === null ? "Nothing known here yet" : counts[kind] ? String(counts[kind]) : kind === "yours" ? "Nothing planned" : "Nothing known now")), h("i", {})), h("button", { type: "button", class: "chip", "aria-pressed": String(isOnly(kind)), "aria-label": "Only " + nameOf(kind), onclick: act(() => (isOnly(kind) ? all() : only(kind))) }, "Only"))), hidden ? h("button", { type: "button", class: "chip in", onclick: act(all) }, "Show all") : null) : null);
}

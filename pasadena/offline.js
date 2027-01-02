// Before you leave: everything the trip needs is put ready, so that it goes on without a signal.
import { CITY, ROOT, index, SIDE, squareNames, inPlain } from "./world.js";

export let state = null;          // null, "busy", or what was kept: { bytes, missing }
export async function keepFor(line, told = () => {}) {
  if (!("serviceWorker" in navigator) || !navigator.onLine) return; state = "busy";
  try {
    const place = (address) => new URL(address, location.href).href, list = new Set([place("./"), place("index.html"), ...performance.getEntriesByType("resource").map((one) => one.name.split("#")[0]).filter((one) => !/\/(live|[tigkra])\//.test(one))]), near = new Set(); for (const name of ["transit", "plain", "photos", "places", "finds"]) list.add(place(ROOT + "pack/" + name + ".json"));
    // Squares within 300 metres of the line, at most 90 of them. The simple map needs only a small part of each.
    const step = Math.max(1, Math.floor(line.length / 900)); for (let k = 0; k < line.length; k += step) { const [x, z] = line[k]; for (const [a, b] of [[0, 0], [300, 0], [-300, 0], [0, 300], [0, -300]]) near.add(Math.floor((x + a) / SIDE) + "_" + Math.floor((z + b) / SIDE)); }
    const real = new Set(index.real ?? []); for (const name of [...near].filter((one) => squareNames().has(one)).slice(0, 90)) { list.add(place(ROOT + "t/" + name + ".bin")); list.add(place(ROOT + "i/" + name + ".json")); if (inPlain()) continue; list.add(place(ROOT + "g/" + name + ".webp")); list.add(place(ROOT + "k/" + name + ".png")); if (real.has(name)) list.add(place(ROOT + "r/" + name + ".bin")); }
    const reg = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready; const worker = reg.active; if (!worker) throw new Error("no helper");
    navigator.serviceWorker.addEventListener("message", ({ data }) => { if (data?.kind !== "kept") return; state = data; told(state); }, { once: true }); worker.postMessage({ kind: "keep", list: [...list] });
  } catch (error) { state = null; console.warn("offline: " + error.message); }
}

// Keeps everything personal in this browser (IndexedDB). Nothing here talks to the internet.
//
// rides, spots    from the first version of skatemap; old ones keep working
// choices         streets you marked: prefer, avoid, never, or a corrected surface
// routes          routes you saved
// ideas           your notes for the maker of the app
// motion          everything the motion sensor said during your rides, see recorder.js
// photos          photos you added to a place; ref says which place
// reports         what you noticed on the street, see guide/reports.js
// settings        everything small: your gear, preferences, answers, own spots and profiles

import { GEAR_KINDS } from "./gear.js";

const STORES = ["rides", "spots", "choices", "routes", "settings", "ideas", "motion", "photos", "reports"];

// Some browsers refuse to keep anything, for instance Safari with "Block All Cookies" on. Then everything works from
// memory, until the page closes. Only for a refusal: with any other error there may be something saved, so that stays an error.
export let lasting = true;
const memory = new Map(STORES.map((name) => [name, new Map()]));
const inMemory = (name) => {
  const items = memory.get(name), sorted = () => [...items.keys()].sort();
  const inside = (range, id) => (typeof range === "string" ? id === range : range.includes(id));
  return {
    get: (id) => ({ result: structuredClone(items.get(id)) }),
    getAll: (range) => ({ result: sorted().filter((id) => !range || inside(range, id)).map((id) => structuredClone(items.get(id))) }),
    put: (item) => { items.set(item.id, structuredClone(item)); return { result: item.id }; },
    delete: (range) => { for (const id of sorted()) if (inside(range, id)) items.delete(id); return {}; },
  };
};

const opened = new Promise((resolve, reject) => {
  const refused = (error) => { if (error?.name !== "SecurityError") return reject(error); lasting = false; resolve(null); };
  let request;
  try { request = indexedDB.open("skatemap", 6); } catch (error) { return refused(error); }
  request.onupgradeneeded = () => {
    for (const name of STORES) {
      if (!request.result.objectStoreNames.contains(name)) {
        request.result.createObjectStore(name, { keyPath: "id" });
      }
    }
  };
  request.onsuccess = () => {
    // A newer version of the app in another tab may need to change the storage.
    request.result.onversionchange = () => request.result.close();
    resolve(request.result);
  };
  request.onerror = () => refused(request.error);
  request.onblocked = () => reject(new Error("skatemap is open in another tab. Close it and reload."));
});

async function run(name, mode, action) {
  const database = await opened;
  if (!database) return action(inMemory(name)).result;
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(name, mode);
    const request = action(transaction.objectStore(name));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

export const all = (name) => run(name, "readonly", (store) => store.getAll());
export const save = (name, item) => run(name, "readwrite", (store) => store.put(item));
export const remove = (name, id) => run(name, "readwrite", (store) => store.delete(id));

// The blocks of a ride are called <ride>-00000 and up; "." is the character after "-".
const blocksOf = (ride) => IDBKeyRange.bound(ride + "-", ride + ".");
export const motionOf = (ride) => run("motion", "readonly", (store) => store.getAll(blocksOf(ride)));
export const removeMotion = (ride) => run("motion", "readwrite", (store) => store.delete(blocksOf(ride)));

export async function readSetting(id, otherwise) {
  const found = await run("settings", "readonly", (store) => store.get(id));
  return found ? found.value : otherwise;
}
export const saveSetting = (id, value) => save("settings", { id, value });

// ---------------------------------------------------------------- small things, read once at the start

const kept = new Map();
// Called when something could not be saved, for instance because the phone is full.
export const trouble = { tell: console.error };

// Reading before ready() is a mistake that would look like "nothing saved", and then be saved over the real thing.
let begun = null, done = false;
const mustBeReady = (id) => { if (!done) throw new Error("the storage is not ready yet: " + id); };
export const read = (id, otherwise) => { mustBeReady(id); return kept.get(id) ?? otherwise; };
export function keep(id, value) {
  mustBeReady(id);
  kept.set(id, value);
  saveSetting(id, value).catch((error) => trouble.tell(error));
}
export const ready = () => (begun ??= (async () => {
  await opened;
  if (lasting) { await takeOver(); await takeOldSpots(); }      // without storage there is nothing from before
  for (const { id, value } of await all("settings")) kept.set(id, value);
  done = true;
})());

// ---------------------------------------------------------------- putting two lots together

const list = (value) => (Array.isArray(value) ? value.filter((one) => one && typeof one === "object") : []);
const byId = (old, more) => [...[...list(old), ...list(more)].reduce((all, one) => all.set(one.id, { ...all.get(one.id), ...one }), new Map()).values()];
// Answers carry a date; the newest one wins.
const newest = (old, more) => [...list(more).reduce((all, [id, one]) =>
  (all.has(id) && (all.get(id)?.date ?? "") > (one?.date ?? "") ? all : all.set(id, one)), new Map(list(old)))];
const JOIN = {
  gears: byId, profiles: byId, own: byId, said: newest, friends: newest,
  facts: (old, more) => Object.fromEntries(newest(Object.entries(old ?? {}), Object.entries(more ?? {}))),
  using: (old, more) => ({ ...old, ...more }), preferences: (old, more) => ({ ...old, ...more }),
  "spots-taken": (old, more) => [...new Set([...(old ?? []), ...(more ?? [])])],
};
const HERE_ONLY = ["guide-moved", "guide-photos-moved", "place"];   // about this browser, not about you

// Puts everything in, or nothing at all: lists is { store: [item, ...] }.
async function putAll(lists) {
  const database = await opened;
  if (!database) {
    for (const [name, items] of Object.entries(lists)) {
      const store = inMemory(name);
      for (const item of items) store.put(name === "settings" && JOIN[item.id] ? { id: item.id, value: JOIN[item.id](store.get(item.id).result?.value, item.value) } : item);
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORES, "readwrite");
    transaction.oncomplete = resolve;
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
    for (const [name, items] of Object.entries(lists)) {
      const store = transaction.objectStore(name);
      for (const item of items) {
        if (name !== "settings" || !JOIN[item.id]) { store.put(item); continue; }
        const old = store.get(item.id);
        old.onsuccess = () => store.put({ id: item.id, value: JOIN[item.id](old.result?.value, item.value) });
      }
    }
  });
}

// ---------------------------------------------------------------- from before

// The guide used to keep its things in two other places in this browser. They are copied once; the originals stay.
async function takeOver() {
  if (!(await readSetting("guide-moved"))) {
    const old = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
    const settings = [{ id: "guide-moved", value: Date.now() }], take = (id, value) => { if (value) settings.push({ id, value }); };
    const gears = list(old("guide-gear")), riding = gears.find((one) => one.id === old("guide-riding")), mode = GEAR_KINDS[riding?.kind]?.mode;
    if (gears.length) take("gears", gears);
    if (mode) { take("mode", mode); take("using", { [mode]: riding.id }); }
    const first = list(old("explore-answers")).filter(([, one]) => one?.kind === "ledge").map(([id, one]) => [id, { value: one.value === "yes" ? "good" : "none", date: one.date }]);
    take("said", newest(first, old("guide-said")));
    take("facts", old("guide-facts"));
    take("friends", old("guide-facts-friends"));
    take("own", old("guide-own"));
    take("profiles", old("guide-profiles"));
    take("profile", old("guide-profile"));
    await putAll({ settings });
  }
  if (!(await readSetting("guide-photos-moved"))) {
    const photos = await new Promise((resolve, reject) => {
      const ask = indexedDB.open("guide-photos", 1);
      ask.onupgradeneeded = () => ask.transaction.abort();       // there never was one
      ask.onerror = (event) => { event.preventDefault(); if (ask.error?.name === "AbortError") resolve([]); else reject(ask.error); };
      ask.onsuccess = () => {
        const all = ask.result.transaction("photos").objectStore("photos").getAll();
        all.onsuccess = () => { ask.result.close(); resolve(all.result); };
        all.onerror = () => reject(all.error);
      };
    });
    await putAll({ photos, settings: [{ id: "guide-photos-moved", value: Date.now() }] });
  }
}

// Notes on the map from the first app become your own spots. They also stay where they were.
async function takeOldSpots() {
  const taken = new Set(await readSetting("spots-taken", []));
  const spots = (await all("spots")).filter((one) => !taken.has(one.id) && Number.isFinite(one.lng) && Number.isFinite(one.lat));
  if (!spots.length) return;
  const place = (one) => "own/" + one.lng + "," + one.lat;
  await putAll({
    settings: [{ id: "spots-taken", value: spots.map((one) => one.id) }, { id: "own", value: spots.map((one) => ({ id: place(one), at: [one.lng, one.lat],
      what: one.kind === "Skatepark" ? one.kind : "Something else", name: one.name, note: one.notes ?? "", secret: false, from: null })) }],
    photos: spots.filter((one) => one.photo).map((one) => ({ id: one.id, ref: place(one), blob: one.photo, added: one.added, date: new Date(one.added).toISOString().slice(0, 10) })),
  });
}

// ---------------------------------------------------------------- a copy in a file

export const asText = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function exportAll() {
  const content = { version: 3 };
  for (const name of STORES) content[name] = await all(name);
  content.settings = content.settings.filter((one) => !HERE_ONLY.includes(one.id));
  content.spots = await Promise.all(content.spots.map(async (spot) =>
    ({ ...spot, photo: spot.photo && await asText(spot.photo) })));
  content.photos = await Promise.all(content.photos.map(async (one) => ({ ...one, blob: await asText(one.blob) })));
  content.motion = await Promise.all(content.motion.map(async (block) => ({ ...block, data: await asText(new Blob([block.data])) })));
  return new Blob([JSON.stringify(content)], { type: "application/json" });
}

// Adds what is in the file. Something with the same id is replaced, answers and gear are put together,
// and nothing else is touched. Everything is checked first: a bad file changes nothing.
export async function importAll(file) {
  let content;
  try { content = JSON.parse(await file.text()); } catch { throw new Error("this is not a skatemap file"); }
  if (![1, 2, 3].includes(content?.version)) throw new Error("this is not a skatemap file");
  const photo = async (text) => {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(text)) throw new Error("a photo in this file is not a photo");
    return (await fetch(text)).blob();
  };
  const lists = {};
  let count = 0;
  for (const name of STORES) {
    lists[name] = [];
    for (const item of content[name] ?? []) {
      if (typeof item?.id !== "string") throw new Error("something in this file has no id");
      if (name === "settings" && HERE_ONLY.includes(item.id)) continue;
      if (name === "rides" && !Array.isArray(item.points)) throw new Error("a ride in this file is not a ride");
      if (name === "reports" && !(Array.isArray(item.at) && item.at.length === 2 && item.at.every(Number.isFinite))) throw new Error("a report in this file has no place");
      if (name === "spots" && item.photo) item.photo = await photo(item.photo);
      if (name === "photos") item.blob = await photo(item.blob);
      if (name === "motion") {
        if (!/^data:application\/octet-stream;base64,/.test(item.data)) throw new Error("the motion in this file is not motion");
        item.data = new Int16Array(await (await fetch(item.data)).arrayBuffer());
      }
      lists[name].push(item);
      count++;
    }
  }
  await putAll(lists);
  return count;
}

// Keeps everything personal in this browser (IndexedDB). Nothing here talks to the internet.
//
// rides, spots    from the first version of skatemap; old ones keep working
// choices         streets you marked: prefer, avoid, never, or a corrected surface
// routes          routes you saved
// ideas           your notes for the maker of the app
// motion          everything the motion sensor said during your rides, see recorder.js
// settings        your preferences, your gear, and which one you use

const STORES = ["rides", "spots", "choices", "routes", "settings", "ideas", "motion"];

const opened = new Promise((resolve, reject) => {
  const request = indexedDB.open("skatemap", 4);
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
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error("skatemap is open in another tab. Close it and reload."));
});

async function run(name, mode, action) {
  const database = await opened;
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
export const removeMotion = (ride) => run("motion", "readwrite", (store) => store.delete(IDBKeyRange.bound(ride + "-", ride + ".")));

export async function readSetting(id, otherwise) {
  const found = await run("settings", "readonly", (store) => store.get(id));
  return found ? found.value : otherwise;
}
export const saveSetting = (id, value) => save("settings", { id, value });

const asText = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export async function exportAll() {
  const content = { version: 2 };
  for (const name of STORES) content[name] = await all(name);
  content.spots = await Promise.all(content.spots.map(async (spot) =>
    ({ ...spot, photo: spot.photo && await asText(spot.photo) })));
  content.motion = await Promise.all(content.motion.map(async (block) => ({ ...block, data: await asText(new Blob([block.data])) })));
  return new Blob([JSON.stringify(content)], { type: "application/json" });
}

// Adds what is in the file. Something with the same id is replaced; nothing else is touched.
export async function importAll(file) {
  const content = JSON.parse(await file.text());
  if (![1, 2].includes(content.version)) throw new Error("this is not a skatemap file");
  let count = 0;
  for (const name of STORES) {
    for (const item of content[name] ?? []) {
      if (typeof item?.id !== "string") throw new Error("something in this file has no id");
      if (name === "spots" && item.photo) {
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(item.photo)) throw new Error("a photo in this file is not a photo");
        item.photo = await (await fetch(item.photo)).blob();
      }
      if (name === "motion") {
        if (!/^data:application\/octet-stream;base64,/.test(item.data)) throw new Error("the motion in this file is not motion");
        item.data = new Int16Array(await (await fetch(item.data)).arrayBuffer());
      }
      await save(name, item);
      count++;
    }
  }
  return count;
}

// Downloads an area pack once and keeps it. After that the app needs no internet: no map server
// and no search service ever hears where you look or where you go.

const FORMAT = 1;

async function newest(id) {
  const address = "packs/" + id + "/pack.json";
  const kept = await caches.open("pack-info");
  try {
    const answer = await fetch(address, { cache: "no-cache" });
    if (!answer.ok) throw new Error("answer " + answer.status);
    await kept.put(address, answer.clone());
    return await answer.json();
  } catch (error) {
    const old = await kept.match(address);    // offline: use what is here
    if (!old) throw new Error("This area is not downloaded yet, and there is no connection (" + error.message + ").");
    return old.json();
  }
}

// also: files from the "later" list that are needed at once. The rest comes when somebody asks: later(file).
export async function loadPack(id, onProgress, also = []) {
  const info = await newest(id);
  if (info.format !== FORMAT) throw new Error("This area pack needs another version of the app. Reload the page.");
  const name = "pack-" + id + "-" + info.made;
  const cache = await caches.open(name);
  const first = { ...info.files, ...Object.fromEntries(also.map((file) => [file, info.later?.[file]])) };
  if (Object.values(first).includes(undefined)) throw new Error("This area pack is too old for this version of the app.");
  const total = Object.values(first).reduce((sum, size) => sum + size, 0);
  let done = 0;

  const get = async (file) => {
    const address = "packs/" + id + "/" + file + "?made=" + encodeURIComponent(info.made);
    let answer = await cache.match(address);
    if (!answer) {
      const fresh = await fetch(address);
      if (!fresh.ok) throw new Error(file + " could not be downloaded (" + fresh.status + ")");
      await cache.put(address, fresh.clone());
      answer = fresh;
    }
    return answer.blob();
  };
  const blob = async (file) => {
    const content = await get(file);
    done += first[file];
    onProgress(done / total);
    return content;
  };
  const asked = new Map();
  const later = (file) => {
    if (!asked.has(file)) asked.set(file, get(file).catch((error) => { asked.delete(file); throw error; }));
    return asked.get(file);
  };

  const files = Object.keys(first);
  const blobs = Object.fromEntries(await Promise.all(files.map(async (file) => [file, await blob(file)])));
  // Older versions of this area are not needed any more.
  for (const old of await caches.keys()) {
    if (old.startsWith("pack-" + id + "-") && old !== name) await caches.delete(old);
  }
  const json = async (file) => JSON.parse(await blobs[file].text());
  return {
    info, network: await json("network.json"), places: await json("places.json"),
    addresses: await json("addresses.json"),
    baseMap: info.base_map.map((file) => new File([blobs[file]], file)),
    megabytes: total / 1e6,
    also: Object.fromEntries(await Promise.all(also.map(async (file) => [file, await json(file)]))), later,
  };
}

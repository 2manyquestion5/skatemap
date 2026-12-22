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

export async function loadPack(id, onProgress) {
  const info = await newest(id);
  if (info.format !== FORMAT) throw new Error("This area pack needs another version of the app. Reload the page.");
  const name = "pack-" + id + "-" + info.made;
  const cache = await caches.open(name);
  const total = Object.values(info.files).reduce((sum, size) => sum + size, 0);
  let done = 0;

  const blob = async (file) => {
    const address = "packs/" + id + "/" + file + "?made=" + encodeURIComponent(info.made);
    let answer = await cache.match(address);
    if (!answer) {
      const fresh = await fetch(address);
      if (!fresh.ok) throw new Error(file + " could not be downloaded (" + fresh.status + ")");
      await cache.put(address, fresh.clone());
      answer = fresh;
    }
    const content = await answer.blob();
    done += info.files[file];
    onProgress(done / total);
    return content;
  };

  const files = Object.keys(info.files);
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
  };
}

// Save this recording: one file with a journey as it was recorded and everything the motion sensor said, to test the step counter with.
// It shows exactly where you went, the ends too. So it is only made when you tap it, it goes to your downloads and it is never part of Share.
import { asText } from "./app/js/store.js";

// The blocks of one journey are called <journey>-00000 and up; "." is the character after "-" (js/recorder.js, js/store.js).
const motionOf = (id) => new Promise((done, fail) => {
  const ask = indexedDB.open("skatemap"); ask.onerror = () => fail(ask.error);
  ask.onsuccess = () => { const base = ask.result, got = base.transaction("motion").objectStore("motion").getAll(IDBKeyRange.bound(id + "-", id + ".")); got.onsuccess = () => { base.close(); done(got.result.filter((one) => one.data?.length)); }; got.onerror = () => { base.close(); fail(got.error); }; };
});
export async function save(ride) {
  const blocks = await motionOf(ride.id), about = "Exactly where you went, the beginning and the end too. Do not share this file.";
  const motion = { sample: ["milliseconds since the sample before", "x", "y", "z in 0.01 m/s2, with gravity", "alpha", "beta", "gamma in 0.1 degree a second"], numbers: "base64, whole numbers of 16 bits, little endian, 7 for each sample", samples: blocks.reduce((sum, one) => sum + one.data.length / 7, 0), blocks: await Promise.all(blocks.map(async ({ start, data }) => ({ start, data: (await asText(new Blob([data]))).split(",")[1] }))) };
  const d = new Date(ride.started), two = (n) => String(n).padStart(2, "0"), name = "recording-" + d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "-" + two(d.getHours()) + two(d.getMinutes()) + ".json";
  const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([JSON.stringify({ format: "skatemap-recording", version: 1, about, ride, motion })], { type: "application/json" })); link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 20000);
  return { name, samples: motion.samples };
}

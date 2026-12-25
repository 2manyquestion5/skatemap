// Unpacks a file of numbers made by make/build.py. Shared by the page and by mesher.js.
const TYPES = { i2: Int16Array, u2: Uint16Array, u4: Uint32Array, u1: Uint8Array, i1: Int8Array, f4: Float32Array };
export async function unpack(answer) {
  const raw = await new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), size = new Uint32Array(raw, 0, 1)[0];
  const about = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))), out = { ...about };
  for (const [name, [type, at, count]] of Object.entries(about.lists)) out[name] = new TYPES[type](raw, 4 + size + at, count);
  delete out.lists; return out;
}

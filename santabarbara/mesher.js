// Works beside the page, so that the map keeps moving: unpacks one square of the city and makes the shapes of its buildings.
import { ShapeUtils, Vector2 } from "./vendor/three.core.js";

import { unpack } from "./mesher-lib.js";

// Every corner gets: where, which way it looks, and for a wall how far along, how high, how long and how high in total. The windows are drawn with those.
function build(s) {
  const spot = [], way = [], wall = [], house = [];
  const corner = (x, y, z, nx, ny, nz, roof, u, v, long, high, n) => { spot.push(x, y, z); way.push(nx * 127, ny * 127, nz * 127, roof ? 127 : 0); wall.push(u, v, long, high); house.push(n); };
  for (let n = 0; n < s.houses; n++) {
    const foot = s.foot[n] / 20, high = s.high[n] / 10, top = foot + high, rings = []; let door = 0;
    for (let r = s.first[n]; r < s.first[n + 1]; r++) { const ring = []; for (let k = s.ring[r]; k < s.ring[r + 1]; k++) ring.push([s.point[k * 2] / 100, s.point[k * 2 + 1] / 100]); if (ring.length > 2) rings.push(ring); }
    if (!rings.length) continue;
    rings[0].forEach((a, k) => { const b = rings[0][(k + 1) % rings[0].length]; door = Math.max(door, Math.hypot(b[0] - a[0], b[1] - a[1])); });
    for (const ring of rings) for (let k = 0; k < ring.length; k++) {
      const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % ring.length], long = Math.hypot(bx - ax, bz - az); if (long < 0.05) continue;
      const nx = -(bz - az) / long, nz = (bx - ax) / long, sign = long === door ? -long : long, low = foot - 2.5;       // a negative length: this is the wall with the door
      for (const [x, z, u, y] of [[ax, az, 0, low], [bx, bz, long, low], [bx, bz, long, top], [ax, az, 0, low], [bx, bz, long, top], [ax, az, 0, top]]) corner(x, y, z, nx, 0, nz, false, u, y - foot, sign, high, n);
    }
    const flat = rings.map((ring) => ring.map(([x, z]) => new Vector2(x, z))), all = flat.flat();
    let cut = []; try { cut = ShapeUtils.triangulateShape(flat[0], flat.slice(1)); } catch { cut = []; }
    for (const [a, b, c] of cut) { const p = all[a], q = all[b], r = all[c], turned = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y) > 0; for (const one of turned ? [p, r, q] : [p, q, r]) corner(one.x, top, one.y, 0, 1, 0, true, 0, high, 0, high, n); }
  }
  return { spot: new Float32Array(spot), way: new Int8Array(way), wall: new Float32Array(wall), house: new Uint16Array(house) };
}
// For the simple map: only the shape on the ground.
function flat(s) {
  const spot = [], house = []; for (let n = 0; n < s.houses; n++) { const rings = []; for (let r = s.first[n]; r < s.first[n + 1]; r++) { const ring = []; for (let k = s.ring[r]; k < s.ring[r + 1]; k++) ring.push(new Vector2(s.point[k * 2] / 100, s.point[k * 2 + 1] / 100)); if (ring.length > 2) rings.push(ring); } if (!rings.length) continue; const all = rings.flat(); let cut = []; try { cut = ShapeUtils.triangulateShape(rings[0], rings.slice(1)); } catch { continue; } for (const three of cut) for (const k of three) { spot.push(all[k].x, all[k].y); house.push(n); } }
  return { spot: new Float32Array(spot), way: new Int8Array(0), wall: new Float32Array(0), house: new Uint16Array(house) };
}
// The real roofs come as triangles already.
function real(s) {
  const count = s.house.length, spot = new Float32Array(count * 3); for (let k = 0; k < count * 3; k++) spot[k] = s.spot[k] / 100;
  const wall = new Float32Array(count * 4); for (let k = 0; k < count * 4; k++) wall[k] = s.wall[k] / 100;
  return { spot, way: new Int8Array(s.way), wall, house: new Uint16Array(s.house) };
}
self.onmessage = async ({ data: { id, address, kind } }) => {
  try {
    const answer = await fetch(address); if (!answer.ok) throw new Error(address + " is not there");
    const square = await unpack(answer), mesh = kind === "real" ? real(square) : kind === "flat" ? flat(square) : build(square), copy = {};
    if (kind !== "real") for (const [name, one] of Object.entries(square)) copy[name] = ArrayBuffer.isView(one) ? one.slice() : one;
    self.postMessage({ id, mesh, square: copy }, [mesh.spot.buffer, mesh.way.buffer, mesh.wall.buffer, mesh.house.buffer]);
  } catch (error) { self.postMessage({ id, error: error.message }); }
};

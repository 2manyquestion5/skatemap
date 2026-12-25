// The street network of an area, ready for fast questions: what does this street say, which
// streets meet here, which street is nearest, are these two places connected.

export const MAY = { walk: 1, bike: 2, bikeBack: 4, bridge: 8, tunnel: 16 };
const CELL = 0.002; // degrees; the size of one square of the lookup grid

export function metresBetween([lng1, lat1], [lng2, lat2]) {
  const rad = Math.PI / 180;
  const x = (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  return Math.hypot(x, (lat2 - lat1) * rad) * 6371000;
}

export class Network {
  constructor(raw, info) {
    const { streets, nodes } = raw;
    this.info = info;
    this.count = streets.start.length;
    this.nodeCount = nodes.lon.length;
    this.start = Int32Array.from(streets.start);
    this.end = Int32Array.from(streets.end);
    this.length = Float32Array.from(streets.length, (tenths) => tenths / 10);
    this.lng = Float64Array.from(nodes.lon, (n) => n / 1e6);
    this.lat = Float64Array.from(nodes.lat, (n) => n / 1e6);
    this.crossing = Uint8Array.from(nodes.crossing);  // 0 none, 1 signals, 2 a marked crossing
    this.may = Uint8Array.from(streets.may);
    this.way = streets.way;
    this.speed = streets.speed;
    this.width = streets.width;
    this.slope = streets.slope;
    this.green = Float32Array.from(streets.green, (n) => n / 10);
    this.names = raw.names;
    this.nameOf = streets.name;
    this.kinds = raw.kinds;
    this.kindOf = Uint8Array.from(streets.kind);
    this.between = streets.between;
    this.facts = raw.facts;
    this.#connect();
    this.#index();
  }

  name(i) { return this.nameOf[i] ? this.names[this.nameOf[i] - 1] : null; }
  kind(i) { return this.kinds[this.kindOf[i]]; }

  // One fact as a word, or null when nobody knows.
  fact(name, i) {
    const code = this.facts[name].value[i];
    return code ? this.info.words[name][code - 1] : null;
  }

  // Which source said it, and how sure that is (1 sources disagree, 2 likely, 3 sure).
  origin(name, i) {
    const code = this.facts[name].from[i];
    return { source: this.info.sources[code >> 2], sure: code & 3 };
  }

  // The line of a street as [lng, lat] pairs, from its start to its end.
  line(i) {
    let lng = Math.round(this.lng[this.start[i]] * 1e6), lat = Math.round(this.lat[this.start[i]] * 1e6);
    const points = [[lng / 1e6, lat / 1e6]];
    const steps = this.between[i];
    for (let k = 0; k < steps.length; k += 2) {
      lng += steps[k];
      lat += steps[k + 1];
      points.push([lng / 1e6, lat / 1e6]);
    }
    points.push([this.lng[this.end[i]], this.lat[this.end[i]]]);
    return points;
  }

  // For every junction the streets that touch it: streetsAt[first[n]] up to streetsAt[first[n + 1]].
  #connect() {
    const first = new Int32Array(this.nodeCount + 1);
    for (let i = 0; i < this.count; i++) { first[this.start[i] + 1]++; first[this.end[i] + 1]++; }
    for (let n = 0; n < this.nodeCount; n++) first[n + 1] += first[n];
    const at = first.slice(), streetsAt = new Int32Array(this.count * 2);
    for (let i = 0; i < this.count; i++) {
      streetsAt[at[this.start[i]]++] = i;
      streetsAt[at[this.end[i]]++] = i;
    }
    this.first = first;
    this.streetsAt = streetsAt;
  }

  // A grid over the map, with the streets in every square.
  #index() {
    this.grid = new Map();
    for (let i = 0; i < this.count; i++) {
      const line = this.line(i);
      const seen = new Set();
      for (let k = 1; k < line.length; k++) {
        const [a, b] = [line[k - 1], line[k]];
        const x1 = Math.floor(Math.min(a[0], b[0]) / CELL), x2 = Math.floor(Math.max(a[0], b[0]) / CELL);
        const y1 = Math.floor(Math.min(a[1], b[1]) / CELL), y2 = Math.floor(Math.max(a[1], b[1]) / CELL);
        for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) seen.add(x + "," + y);
      }
      for (const key of seen) {
        if (!this.grid.has(key)) this.grid.set(key, []);
        this.grid.get(key).push(i);
      }
    }
  }

  // The nearest street to a point that passes the test, or null:
  // { street, along (0 at its start, 1 at its end), point, metres }
  nearest(point, within = 300, test = () => true) {
    const [lng, lat] = point;
    const squeeze = Math.cos((lat * Math.PI) / 180), perDegree = 111195;
    const reachX = Math.ceil(within / (CELL * perDegree * squeeze)), reachY = Math.ceil(within / (CELL * perDegree));
    const cx = Math.floor(lng / CELL), cy = Math.floor(lat / CELL);
    let best = null;
    const seen = new Set();
    for (let x = cx - reachX; x <= cx + reachX; x++) for (let y = cy - reachY; y <= cy + reachY; y++) {
      for (const i of this.grid.get(x + "," + y) ?? []) {
        if (seen.has(i) || !test(i)) continue;
        seen.add(i);
        const line = this.line(i);
        let passed = 0, whole = 0, found = null;
        for (let k = 1; k < line.length; k++) {
          const ax = (line[k - 1][0] - lng) * squeeze, ay = line[k - 1][1] - lat;
          const bx = (line[k][0] - lng) * squeeze, by = line[k][1] - lat;
          const dx = bx - ax, dy = by - ay, size = dx * dx + dy * dy;
          const part = size ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / size)) : 0;
          const metres = Math.hypot(ax + part * dx, ay + part * dy) * perDegree;
          const piece = Math.sqrt(size) * perDegree;
          if (!found || metres < found.metres) {
            found = { metres, at: passed + part * piece, point: [line[k - 1][0] + part * (line[k][0] - line[k - 1][0]),
              line[k - 1][1] + part * (line[k][1] - line[k - 1][1])] };
          }
          passed += piece;
          whole = passed;
        }
        if (found.metres <= within && (!best || found.metres < best.metres)) {
          best = { street: i, along: whole ? found.at / whole : 0, point: found.point, metres: found.metres };
        }
      }
    }
    return best;
  }

  // Marks the streets that belong to the largest connected part, for the streets that pass the
  // test. Starting a route on a loose bit of footpath would lead nowhere.
  mainPart(test) {
    const parent = Int32Array.from({ length: this.nodeCount }, (_, n) => n);
    const root = (n) => { while (parent[n] !== n) { parent[n] = parent[parent[n]]; n = parent[n]; } return n; };
    for (let i = 0; i < this.count; i++) if (test(i)) parent[root(this.start[i])] = root(this.end[i]);
    const size = new Float64Array(this.nodeCount);
    for (let i = 0; i < this.count; i++) if (test(i)) size[root(this.start[i])] += this.length[i];
    let largest = 0;
    for (let n = 0; n < this.nodeCount; n++) if (size[n] > size[largest]) largest = n;
    return Uint8Array.from({ length: this.count }, (_, i) => (test(i) && root(this.start[i]) === largest ? 1 : 0));
  }
}

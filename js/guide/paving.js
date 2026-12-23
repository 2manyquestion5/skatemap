// The paving, drawn on the map: every road, bike path and sidewalk with the pattern of what it is made of.

const LOOSE = ["compacted", "fine_gravel", "gravel", "dirt", "sand", "grass", "woodchips", "unpaved", "grass_pavers"];
export const GROUND = [
  { id: "asphalt", label: "Asphalt", words: ["asphalt", "rubber", "sealed"], colour: "#525b69" },
  { id: "slabs", label: "Concrete", words: ["concrete", "concrete_slabs"], colour: "#99a2a6" },
  { id: "bricks", label: "Bricks", words: ["bricks"], colour: "#985b49" },
  { id: "blocks", label: "Blocks", words: ["concrete_blocks"], colour: "#6c7a80" },
  { id: "tiles", label: "Tiles", words: ["tiles"], colour: "#b1a998" },
  { id: "cobbles", label: "Cobbles", words: ["cobbles", "rough_cobbles", "decorative"], colour: "#7e6b56" },
  { id: "loose", label: "Loose", words: LOOSE, colour: "#b8985e" },
  { id: "vague", label: "Not known", words: [], colour: "#3a404b" },
];
export const groundOf = (paving) => GROUND.find((one) => one.words.includes(paving)) ?? GROUND.at(-1);

const chance = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const shade = (hex, by) => "rgb(" + [1, 3, 5].map((k) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(k, k + 2), 16) * by)))).join(",") + ")";

// One small square that fits against itself on every side. laid: "rows" for stones that are not in herringbone.
// clear: only the joints, see-through, to lay over the real colour of a street.
export function pattern({ id, colour }, laid = "usual", clear = false) {
  const size = { bricks: 48, blocks: 48, tiles: 22, slabs: 64, cobbles: 40, vague: 16 }[id] ?? 64, canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
  canvas.width = canvas.height = size;
  const joint = clear ? "#0000004d" : shade(colour, 0.8), stone = (x, y, w, h, n) => { if (clear) { pen.clearRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6); pen.fillStyle = chance(n) < 0.5 ? "rgba(0,0,0," + chance(n + 9) * 0.1 + ")" : "rgba(255,255,255," + chance(n + 9) * 0.1 + ")"; } else pen.fillStyle = shade(colour, 0.95 + chance(n) * 0.11); pen.fillRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6); };
  pen.fillStyle = joint; pen.fillRect(0, 0, size, size);
  if (id === "blocks" ? laid === "herringbone" : id === "bricks" && laid !== "rows") { const w = 12; for (let x = -1; x < 5; x++) for (let y = -1; y < 5; y++) { const k = (((x - y) % 4) + 4) % 4, n = ((x + 4) % 4) * 7 + ((y + 4) % 4) * 3; if (k === 0) stone(x * w, y * w, 2 * w, w, n); if (k === 3) stone(x * w, y * w, w, 2 * w, n + 50); } }
  else if (id === "blocks" || id === "bricks") for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) stone(c * 24 + (r % 2) * 12, r * 12, 24, 12, r * 5 + ((c + 2) % 2));
  else if (id === "tiles") stone(0, 0, 22, 22, 3);
  else if (id === "slabs") { stone(0, 0, 64, 32, 1); stone(-32, 32, 64, 32, 2); stone(32, 32, 64, 32, 2); }
  else if (id === "cobbles") for (let r = 0; r < 4; r++) for (let c = -1; c < 4; c++) { pen.fillStyle = shade(colour, 0.98 + chance(r * 9 + ((c + 4) % 4)) * 0.16); pen.beginPath(); pen.ellipse(c * 10 + 5 + (r % 2) * 5, r * 10 + 5, 4.4, 4.1, 0, 0, 7); pen.fill(); }
  else if (clear) { pen.clearRect(0, 0, size, size); for (let k = 0; k < 60; k++) { pen.fillStyle = k % 2 ? "#0000001f" : "#ffffff1a"; pen.fillRect(3 + chance(k * 5) * 57, 3 + chance(k * 7) * 57, id === "loose" ? 3 : 1.6, id === "loose" ? 3 : 1.6); } }
  else if (id === "vague") { pen.fillStyle = shade(colour, 0.85); pen.fillRect(0, 0, size, size); pen.strokeStyle = shade(colour, 1.18); pen.lineWidth = 1.5; for (const k of [-16, 0, 16]) { pen.beginPath(); pen.moveTo(k, 16); pen.lineTo(k + 16, 0); pen.stroke(); } }
  else { pen.fillStyle = colour; pen.fillRect(0, 0, size, size); const many = id === "loose" ? 150 : 60; for (let k = 0; k < many; k++) { pen.fillStyle = shade(colour, id === "loose" ? 0.65 + chance(k * 3) * 0.75 : 0.88 + chance(k * 3) * 0.26); pen.fillRect(3 + chance(k * 5) * 57, 3 + chance(k * 7) * 57, id === "loose" ? 3 : 1.6, id === "loose" ? 3 : 1.6); } }
  return canvas;
}

const LAID = ["usual", "herringbone", "rows"], REAL = ["any", ["has", "colour"], ["has", "laid"]];
const pick = (of) => ["match", ["get", "paving"], ...GROUND.slice(0, -1).flatMap((one) => [one.words, of(one)]), of(GROUND.at(-1))];
export function addPaving(map, before) {
  for (const one of GROUND) { const canvas = pattern(one); map.addImage("ground-" + one.id, canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: 2 }); }
  for (const one of GROUND) for (const laid of LAID) { const canvas = pattern(one, laid, true); map.addImage("laid-" + one.id + "-" + laid, canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: 2 }); }
  const shapes = { type: "fill", source: "strips", "source-layer": "shapes" };
  map.addLayer({ id: "paving", ...shapes, minzoom: 12, paint: { "fill-color": ["case", ["has", "colour"], ["to-color", ["get", "colour"], "#3a404b"], pick((one) => one.colour)] } }, before);
  map.addLayer({ id: "paving-drawn", ...shapes, minzoom: 14.8, filter: ["!", REAL], paint: { "fill-pattern": pick((one) => "ground-" + one.id) } }, before);
  // Where the city pack knows the real colour or how the stones lie, that is what you see.
  map.addLayer({ id: "paving-laid", ...shapes, minzoom: 14.8, filter: REAL, paint: { "fill-pattern": ["concat", "laid-", pick((one) => one.id), "-", ["match", ["get", "laid"], ["herringbone", "rows"], ["get", "laid"], "usual"]] } }, before);
  map.addLayer({ id: "kerbs", type: "line", source: "strips", "source-layer": "shapes", minzoom: 15.4, paint: { "line-color": "#1c1f27", "line-opacity": 0.55, "line-width": ["interpolate", ["linear"], ["zoom"], 15.4, 0.3, 18, 1.6] } }, before);
}
// Show one kind of ground and let the rest sink back; strength is how loud the paving may be.
export function showPaving(map, chosen, strength) {
  const loud = chosen ? ["match", ["get", "paving"], chosen.words.length ? chosen.words : ["-"], chosen.words.length ? 1 : 0.1, chosen.words.length ? 0.1 : 1] : strength;
  const vague = chosen && !chosen.words.length ? ["match", ["get", "paving"], GROUND.flatMap((one) => one.words), 0.1, 1] : loud;
  map.setPaintProperty("paving", "fill-opacity", vague);
  for (const id of ["paving-drawn", "paving-laid"]) map.setPaintProperty(id, "fill-opacity", ["interpolate", ["linear"], ["zoom"], 14.8, 0, 15.5, vague]);
}
// Who says what the ground is, at a place on the screen. Only when the pack tells.
const BY = { map: "from the map", person: "somebody went to look", model: "a guess from photos by a computer model" };
export function whoSays(map, at) {
  const [one] = map.getLayer("paving") ? map.queryRenderedFeatures(map.project(at), { layers: ["paving"] }) : []; if (!BY[one?.properties.by]) return "";
  const { laid, by } = one.properties;
  return "The ground right here: " + groundOf(one.properties.paving).label.toLowerCase() + (laid ? ", " + (laid === "rows" ? "in rows" : laid) : "") + ". That is " + BY[by] + ".";
}

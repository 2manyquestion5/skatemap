// You, as a drawing: a person you put together, or an animal of the city. All in a box of 100 by 140. The extras are only for looks.
const INK = "#1d2129", E = (x, y, rx, ry, f, more = "") => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '" ' + more + "/>", R = (x, y, w, h, r, f) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + f + '"/>', P = (d, f) => '<path d="' + d + '" fill="' + f + '"/>', L = (d, c, w) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
export const WHO = { person: "Person", frog: "Frog", pigeon: "Pigeon", cat: "Cat", gull: "Seagull" };
export const SKINS = { light: { label: "Light", main: "#f3d0b0" }, sand: { label: "Sand", main: "#e2b088" }, tan: { label: "Tan", main: "#c98a5e" }, brown: { label: "Brown", main: "#9a6240" }, deep: { label: "Deep brown", main: "#6b4029" }, dark: { label: "Dark", main: "#472a1c" } };
export const HAIRS = { dark: { label: "Dark", main: "#2a211e" }, brown: { label: "Brown", main: "#6b4126" }, red: { label: "Red", main: "#c4572a" }, blond: { label: "Blond", main: "#e4bd62" }, grey: { label: "Grey", main: "#b4b8bf" }, blue: { label: "Blue", main: "#3d6fd8" }, pink: { label: "Pink", main: "#f27aa8" }, green: { label: "Green", main: "#3f9a63" } };
export const STYLES = { short: "Short hair", long: "Long hair", curly: "Curls", bun: "Bun", bald: "No hair", scarf: "Headscarf", cap: "Cap" };
export const SHIRTS = { yellow: { label: "Yellow", main: "#ffc52e" }, red: { label: "Red", main: "#e5432f" }, blue: { label: "Blue", main: "#2f8f9d" }, purple: { label: "Purple", main: "#a77bc4" }, green: { label: "Green", main: "#62a85a" }, black: { label: "Black", main: "#2b303b" }, white: { label: "White", main: "#f4f1ea" } };
const eyes = (y, d = 9) => E(50 - d, y, 2.6, 3, INK) + E(50 + d, y, 2.6, 3, INK);
function body(shirt, limb, chair) {
  const top = L("M33 72L24 93", shirt, 10) + L("M67 72L76 93", shirt, 10) + E(23.5, 96, 5, 5, limb) + E(76.5, 96, 5, 5, limb) + R(31, 62, 38, 42, 13, shirt), shoe = (x, y) => R(x, y, 16, 8, 4, "#fffdf7") + R(x, y + 6, 16, 3, 1.5, "#e5432f");
  if (!chair) return L("M43 98v28", "#5877a8", 11) + L("M57 98v28", "#5877a8", 11) + shoe(33, 126) + shoe(51, 126) + top;
  const wheel = (x) => '<ellipse cx="' + x + '" cy="112" rx="7" ry="22" fill="#fffdf7" stroke="' + INK + '" stroke-width="4"/>' + E(x, 112, 2.5, 6, "#9aa4b5");
  return R(27, 74, 46, 36, 6, "#3b414c") + top.replace(L("M33 72L24 93", shirt, 10), L("M33 72L22 90", shirt, 10)).replace(L("M67 72L76 93", shirt, 10), L("M67 72L78 90", shirt, 10)) + R(30, 98, 40, 9, 4, "#5b616e") + L("M41 101v22", "#5877a8", 12) + L("M59 101v22", "#5877a8", 12) + shoe(31, 124) + shoe(53, 124) + R(28, 133, 44, 3, 1.5, "#5b616e") + wheel(20) + wheel(80);
}
function human({ skin, hair, style, shirt, chair }) {
  const s = SKINS[skin]?.main ?? SKINS.tan.main, c = HAIRS[hair]?.main ?? HAIRS.dark.main, top = P("M30 38C28 14 72 14 70 38C66 28 58 27 50 27S34 28 30 38z", c), face = E(50, 39, 19, 20, s), look = eyes(41) + L("M44 49.500q6 4.500 12 0", INK, 2.2) + E(37, 47, 3, 2, "#e5432f33") + E(63, 47, 3, 2, "#e5432f33");
  const behind = { long: P("M28 38C26 8 74 8 72 38V68Q50 76 28 68z", c), curly: [[31, 32], [35, 22], [45, 16], [56, 16], [66, 22], [70, 32], [29, 43], [71, 43]].map(([x, y]) => E(x, y, 8, 8, c)).join(""), bun: E(50, 13, 9, 8, c), scarf: P("M27 40C25 9 75 9 73 40C73 56 70 66 64 70H36C30 66 27 56 27 40z", c) }[style] ?? "";
  const front = { short: top, long: top, bun: top, curly: P("M31 35C32 22 68 22 69 35C62 28 38 28 31 35z", c), scarf: '<path d="M50 20C66 20 69 31 69 40C69 53 61 62 50 62S31 53 31 40C31 31 34 20 50 20zM50 26C39 26 36 33 36 41C36 51 42 57 50 57S64 51 64 41C64 33 61 26 50 26z" fill="' + c + '" fill-rule="evenodd"/>', cap: P("M30 34C29 10 71 10 70 34z", c) + R(29, 31, 50, 5, 2.5, c) + E(50, 16.500, 2.500, 2, "#ffffff99") }[style] ?? "";
  return (style === "scarf" ? "" : behind) + body(SHIRTS[shirt]?.main ?? SHIRTS.yellow.main, s, chair) + R(44, 54, 12, 13, 5, s) + (style === "scarf" ? behind : "") + face + look + front;
}
const bird = (belly, back, feet, edge = "") => L("M43 112v18M57 112v18", feet, 5) + L("M37 132h12M51 132h12", feet, 5) + E(50, 86, 27, 32, belly, edge) + P("M26 72C14 88 18 108 28 114C30 98 30 84 26 72z", back) + P("M74 72C86 88 82 108 72 114C70 98 70 84 74 72z", back);
const ANIMALS = {
  frog: (shirt) => { const g = "#6fb457"; return body(shirt, g) + E(50, 43, 24, 18, g) + E(36, 27, 9, 9, g) + E(64, 27, 9, 9, g) + E(36, 26, 5.5, 5.5, "#fffdf7") + E(64, 26, 5.5, 5.5, "#fffdf7") + E(36.5, 26.5, 2.8, 3, INK) + E(63.5, 26.5, 2.8, 3, INK) + L("M36 47q14 10 28 0", INK, 2.4); },
  cat: (shirt) => { const c = "#f0a04b"; return L("M66 100C88 104 88 84 82 76", c, 7) + body(shirt, c) + P("M30 34L31 11 47 23z", c) + P("M70 34L69 11 53 23z", c) + P("M34 27L34.500 17 42 23z", "#f7c9b6") + P("M66 27L65.500 17 58 23z", "#f7c9b6") + E(50, 40, 22, 19, c) + E(50, 48, 10, 7, "#fff1dd") + eyes(38) + P("M47 44h6l-3 3.500z", "#e5736a") + L("M50 47.500q-3 4-6 1.500M50 47.500q3 4 6 1.500", INK, 1.8) + L("M27 43l-8-2M27 48l-8 2M73 43l8-2M73 48l8 2", "#8a5a24", 1.5) + L("M50 21v7M43 22.500l1.500 5M57 22.500l-1.500 5", "#d07f2c", 3); },
  pigeon: () => bird("#9aa4b5", "#7b8494", "#e98b76") + E(50, 93, 17, 22, "#c3cad6") + E(50, 60, 17, 9, "#5b9c8a") + E(50, 56, 16, 7, "#a77bc4") + E(50, 38, 18, 19, "#7b8494") + E(41, 36, 4.6, 4.6, "#ffb13d") + E(59, 36, 4.6, 4.6, "#ffb13d") + E(41, 36, 2.2, 2.2, INK) + E(59, 36, 2.2, 2.2, INK) + P("M45 43h10l-5 10z", "#3b414c") + E(50, 43.5, 5.5, 2.5, "#fffdf7"),
  gull: () => bird("#fffdf7", "#b8c0cd", "#ffb13d", 'stroke="#d5d9e0" stroke-width="1.5"') + E(50, 40, 18.5, 20, "#fffdf7", 'stroke="#d5d9e0" stroke-width="1.5"') + eyes(36, 8) + P("M43 42h14l-5 14q-2 3-4 0z", "#ffb13d") + E(50, 53, 2, 2, "#e5432f"),
};
// Where a hat, glasses and a scarf go on each head.
const PLACES = { person: [0, 41], frog: [-9, 26.5], cat: [-1, 38], pigeon: [0, 36], gull: [-1, 36] };
const HELMET = P("M28 35C28 8 72 8 72 35z", "#2f55e7") + R(26, 32, 48, 5, 2.5, "#2340b4") + L("M42 14v14M50 12v16M58 14v14", "#00000033", 2.5), GLASSES = L("M32 0h36", INK, 2.4) + R(32.5, -3.5, 15, 10, 4.5, INK) + R(52.5, -3.5, 15, 10, 4.5, INK) + L("M36 0l3-1.500M56 0l3-1.500", "#ffffff88", 1.4), SCARF = R(32, 57, 36, 9, 4.5, "#e5432f") + P("M57 62h9l3 22h-9z", "#e5432f") + L("M58.500 79h10M39 57.500l2 8M48 57.500l2 8", "#ffc52e", 2);
export function person(own) {
  const who = WHO[own.who] ? own.who : "person", [hat, look] = PLACES[who], on = own.on ?? [];
  return (who === "person" ? human(own) : ANIMALS[who](SHIRTS[own.shirt]?.main ?? SHIRTS.yellow.main)) + (on.includes("scarf") ? SCARF : "") + (on.includes("sunglasses") ? '<g transform="translate(0 ' + (look - 1.5) + ')">' + GLASSES + "</g>" : "") + (on.includes("helmet") ? '<g transform="translate(0 ' + (hat - 3) + ')">' + HELMET + "</g>" : "");
}
// Only the head, for the map and for small buttons.
export function face(own) {
  if (own.who === "picture" && own.picture) { const one = document.createElement("img"); one.src = own.picture; one.alt = ""; return one; }
  const one = document.createElementNS("http://www.w3.org/2000/svg", "svg"); one.setAttribute("viewBox", "20 5 60 60"); one.setAttribute("aria-hidden", "true"); one.innerHTML = person(own); return one;
}
// Found by going places, never by going fast.
export const EXTRAS = {
  helmet: { name: "Blue helmet", how: "Cross 10 bridges", count: "bridges", of: 10, draw: P("M3 16C3 4 21 4 21 16z", "#2f55e7") + R(2, 15, 20, 3, 1.5, "#2340b4") },
  brick: { name: "Brick sticker", how: "Go 10 km over bricks", count: "bricks", of: 10, draw: E(12, 12, 10, 10, "#ffc52e") + R(6, 8, 12, 8, 1, "#b0705a") + L("M6 12h12M12 8v4M9 12v4M15 12v4", "#efd2c5", 1) },
  sunglasses: { name: "Sunglasses", how: "Pass 10 places with a story", count: "stories", of: 10, draw: L("M2 10h20", INK, 2) + R(2, 9, 9, 7, 3, INK) + R(13, 9, 9, 7, 3, INK) },
  scarf: { name: "Red scarf", how: "Go through 100 different streets", count: "streets", of: 100, draw: R(3, 6, 18, 6, 3, "#e5432f") + P("M14 10h5l2 10h-6z", "#e5432f") + L("M15.500 17.500h5M8 6.500l1 5M12 6.500l1 5", "#ffc52e", 1.3) },
};
// The brick sticker for on a board, drawn around its middle.
export function brick() { const one = document.createElementNS("http://www.w3.org/2000/svg", "g"); one.innerHTML = '<circle r="11.500" fill="#ffc52e" stroke="' + INK + '" stroke-width="2"/>' + R(-7.5, -5, 15, 10, 1, "#b0705a") + L("M-7.500 0h15M0-5v5M-4 0v5M4 0v5", "#efd2c5", 1.2); return one; }

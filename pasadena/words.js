// Plain words for what the map data calls things, so that no page has to show the raw word.
const STREET = { motorway: "Motorway", trunk: "Main road", primary: "Main road", secondary: "Main road", tertiary: "Through road", unclassified: "Local road", residential: "Neighborhood street", living_street: "Slow neighborhood street", service: "Small access road", pedestrian: "Street for walking", footway: "Footpath", path: "Path", cycleway: "Bike path", track: "Farm or forest track", steps: "Stairs", bridleway: "Horse path", busway: "Bus road", road: "Road" };
export const streetWord = (kind) => STREET[String(kind ?? "").replace("_link", "")] ?? "Street";
const bare = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
// The line under a title, without saying the title again: "Shop" with "Shop, open now" gives "Open now", and "Homes" with "Homes" gives nothing.
export function second(title, text) {
  const a = bare(title), b = String(text ?? "").trim(); if (!b || bare(b) === a) return ""; if (!a || !bare(b).startsWith(a + ", ")) return b;
  const rest = b.normalize("NFC").slice(a.length + 1).trim(); return rest ? rest[0].toUpperCase() + rest.slice(1) : "";
}

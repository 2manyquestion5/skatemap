// Stands in for js/gear.js of the older skate app: what you ride, what it is made of, and how much of the street you feel through it.
//
// Every part has two labels. "routes" is used for your routes now: wheels and tyres, through feel(). The rest is saved with every ride, so that
// many rides can show later what it does. Nobody has measured that yet, so the app does not say what a riser pad does.
// What you never set is a guess (the usual size), and it is saved with a ride as "not known". gear.sure is the list of parts that you did set.

export const GEAR_KINDS = {
  skateboard: { mode: "skate", label: "Skateboard", wheel: 53, hardness: 99 },
  cruiser: { mode: "skate", label: "Cruiser", wheel: 60, hardness: 78 },
  longboard: { mode: "skate", label: "Longboard", wheel: 70, hardness: 80 },
  inline: { mode: "skate", label: "Rollerblades", wheel: 80, hardness: 84 },
  scooter: { mode: "skate", label: "Scooter", wheel: 200, air: false, suspension: false },
  escooter: { mode: "bike", label: "Electric scooter", wheel: 216, air: true, suspension: false },
  bike: { mode: "bike", label: "Bike", tyre: 37, air: true, suspension: false },
  shoes: { mode: "walk", label: "Shoes" },
  surfboard: { mode: "walk", label: "Surfboard" },
};
export const BOARDS = ["skateboard", "cruiser", "longboard"];
// On these you walk, so what the phone feels are steps and not the street.
export const NO_WHEELS = ["shoes", "surfboard"];

export const FIRST_GEAR = [
  { id: "gear-skate", name: "My skateboard", kind: "skateboard", wheel: 53, hardness: 99 },
  { id: "gear-bike", name: "My bike", kind: "bike", tyre: 37, air: true, suspension: false },
  { id: "gear-walk", name: "On foot", kind: "shoes" },
];

// ---------------------------------------------------------------- parts

const inch = (v) => { const whole = Math.floor(v), part = Math.round((v - whole) * 8); return part === 8 ? whole + 1 + "”" : whole + (part ? " " + { 1: "1/8", 2: "1/4", 3: "3/8", 4: "1/2", 5: "5/8", 6: "3/4", 7: "7/8" }[part] : "") + "”"; };
const feet = (v) => Math.floor(v / 12) + "’" + Math.round(v % 12) + "”";
const range = (label, low, high, step, says) => ({ label, low, high, step, says }), pick = (label, ...list) => ({ label, list }), note = (label, hint) => ({ label, note: hint });
const soft = (v) => v + "A, " + (v < 85 ? "soft" : v < 95 ? "in between" : "hard"), mm = (v) => v + " mm";
export const FIELDS = {
  wheel: range("Size", 48, 125, 1, mm), hardness: range("Hardness", 74, 104, 1, soft),
  riser: pick("Thickness", [0, "None"], [1.5, "1/16”"], [3, "1/8”"], [6, "1/4”"], [12, "1/2”"]), riserSoft: pick("Rubber", ["soft", "Soft"], ["hard", "Hard"]),
  axle: range("Width", 5, 11, 0.125, inch), stand: pick("Height", ["low", "Low"], ["mid", "Mid"], ["high", "High"]),
  bushings: pick("Bushings", ["soft", "Soft"], ["medium", "Medium"], ["hard", "Hard"]),
  width: range("Width", 6, 11, 0.125, inch), length: range("Length", 22, 48, 0.25, inch), ply: pick("Made of", ["7", "7 ply maple"], ["8", "8 ply maple"], ["bamboo", "Bamboo"], ["plastic", "Plastic"], ["other", "Something else"]),
  bearings: note("Bearings", "Brand, or when you cleaned them"),
  count: pick("Wheels on each skate", [3, "3"], [4, "4"], [5, "5"]), rocker: pick("Wheel line", ["flat", "Flat"], ["rockered", "Rockered"], ["hilo", "Hi-lo"]), rail: pick("Frame", ["aluminium", "Aluminium"], ["plastic", "Plastic"], ["other", "Something else"]), boot: pick("Boot", ["soft", "Soft"], ["hard", "Hard"]),
  air: pick("Tyres", [true, "With air"], [false, "Solid rubber"]), suspension: pick("Suspension", [false, "None"], [true, "Yes"]), standLow: pick("Deck", ["low", "Low"], ["mid", "Mid"], ["high", "High"]),
  tyre: range("Width", 20, 65, 1, mm), pressure: pick("Pressure", ["soft", "Soft"], ["normal", "Normal"], ["firm", "Firm"]), frame: pick("Frame", ["steel", "Steel"], ["aluminium", "Aluminium"], ["carbon", "Carbon"], ["other", "Something else"]),
  sole: pick("Sole", ["thin", "Thin"], ["normal", "Normal"], ["thick", "Thick"]), long: range("Length", 36, 132, 1, feet), litres: range("Volume", 15, 120, 1, (v) => v + " litres"), fins: pick("Fins", ["none", "None"], ["single", "One"], ["twin", "Two"], ["three", "Three"], ["four", "Four"]),
};
const WHEEL_OF = { scooter: range("Size", 90, 300, 1, mm), escooter: range("Size", 150, 300, 1, mm), inline: range("Size", 55, 125, 1, mm) };
export const fieldOf = (gear, key) => (key === "wheel" && WHEEL_OF[gear.kind]) || FIELDS[key];
const part = (id, label, routes, ...keys) => ({ id, label, routes, keys });
const BOARD = [part("wheels", "Wheels", true, "wheel", "hardness"), part("riser", "Riser pads", false, "riser", "riserSoft"), part("trucks", "Trucks", false, "axle", "stand"), part("bushings", "Bushings", false, "bushings"), part("deck", "Deck", false, "width", "length", "ply"), part("bearings", "Bearings", false, "bearings")];
const ROLLER = [part("wheels", "Wheels", true, "wheel"), part("tyres", "Tyres", true, "air"), part("suspension", "Suspension", true, "suspension"), part("deck", "Deck", false, "standLow")];
const PARTS = {
  skateboard: BOARD, cruiser: BOARD, longboard: BOARD, scooter: ROLLER, escooter: ROLLER,
  inline: [part("wheels", "Wheels", true, "wheel", "hardness"), part("count", "Wheels on each skate", false, "count"), part("rocker", "Wheel line", false, "rocker"), part("rail", "Frame", false, "rail"), part("boot", "Boot", false, "boot"), part("bearings", "Bearings", false, "bearings")],
  bike: [part("tyres", "Tyres", true, "tyre", "air"), part("suspension", "Suspension", true, "suspension"), part("pressure", "Tyre pressure", false, "pressure"), part("frame", "Frame", false, "frame")],
  shoes: [part("sole", "Sole", false, "sole")], surfboard: [part("long", "Length", false, "long"), part("litres", "Volume", false, "litres"), part("fins", "Fins", false, "fins")],
};
export const partsOf = (gear) => PARTS[gear.kind];

// Pick a type and get a normal setup. These are usual sizes in shops, not measurements of yours.
const DECK = { riser: 0, riserSoft: "soft", axle: 8.25, stand: "mid", bushings: "medium", width: 8.25, length: 32, ply: "7" };
export const TYPES = {
  skateboard: { street: ["Street", { wheel: 53, hardness: 99, ...DECK }], park: ["Park and bowl", { wheel: 56, hardness: 97, ...DECK, axle: 8.5, width: 8.5 }], filmer: ["Soft wheels", { wheel: 56, hardness: 80, ...DECK, riser: 3 }] },
  cruiser: { cruiser: ["Cruiser", { wheel: 60, hardness: 78, ...DECK, riser: 3, width: 8.5, length: 29 }], penny: ["Small and plastic", { wheel: 59, hardness: 78, ...DECK, axle: 6, width: 6, length: 22, ply: "plastic" }] },
  longboard: { carve: ["Carving", { wheel: 70, hardness: 80, ...DECK, axle: 9.75, stand: "high", bushings: "soft", width: 9.5, length: 38 }], downhill: ["Downhill", { wheel: 72, hardness: 78, ...DECK, axle: 9.75, bushings: "hard", width: 9.75, length: 36 }], dance: ["Dancing", { wheel: 70, hardness: 80, ...DECK, axle: 9.75, bushings: "soft", width: 9.5, length: 46 }] },
  inline: { fitness: ["Fitness", { wheel: 80, hardness: 84, count: 4, rocker: "flat", rail: "aluminium", boot: "soft" }], urban: ["City", { wheel: 80, hardness: 85, count: 4, rocker: "flat", rail: "aluminium", boot: "hard" }], big: ["Three big wheels", { wheel: 110, hardness: 85, count: 3, rocker: "flat", rail: "aluminium", boot: "hard" }], park: ["Park", { wheel: 60, hardness: 90, count: 4, rocker: "flat", rail: "plastic", boot: "hard" }] },
  scooter: { city: ["City", { wheel: 200, air: false, suspension: false, standLow: "low" }], trick: ["Trick", { wheel: 110, air: false, suspension: false, standLow: "low" }] },
  escooter: { electric: ["Electric", { wheel: 216, air: true, suspension: false, standLow: "mid" }] },
  bike: { city: ["City", { tyre: 37, air: true, suspension: false, pressure: "normal", frame: "steel" }], road: ["Road", { tyre: 28, air: true, suspension: false, pressure: "firm", frame: "aluminium" }], mountain: ["Mountain", { tyre: 57, air: true, suspension: true, pressure: "soft", frame: "aluminium" }], cargo: ["Cargo", { tyre: 50, air: true, suspension: false, pressure: "normal", frame: "steel" }] },
  shoes: { run: ["Running shoes", { sole: "thick" }], sneakers: ["Sneakers", { sole: "normal" }], sandals: ["Sandals", { sole: "thin" }], boots: ["Boots", { sole: "thick" }] },
  surfboard: { short: ["Short", { long: 72, litres: 30, fins: "three" }], long: ["Long", { long: 108, litres: 65, fins: "single" }], foam: ["Foam", { long: 96, litres: 75, fins: "three" }], body: ["Body", { long: 42, litres: 20, fins: "none" }] },
};
export const typeOf = (gear) => (TYPES[gear.kind][gear.type] ? gear.type : Object.keys(TYPES[gear.kind])[0]);
// The usual size of a part, and what we work with: what you said, else the usual.
const usual = (kind, type) => ({ ...(TYPES[kind][type] ?? Object.values(TYPES[kind])[0])[1] });
export const isSure = (gear, key) => !!gear.sure?.includes(key);
export const valueOf = (gear, key) => gear[key] ?? usual(gear.kind, gear.type)[key];
export function setPart(gear, key, value) { gear[key] = value; gear.sure = [...new Set([...(gear.sure ?? []), key])]; }
export function forgetPart(gear, key) { gear.sure = (gear.sure ?? []).filter((one) => one !== key); const was = usual(gear.kind, gear.type)[key]; if (was === undefined) delete gear[key]; else gear[key] = was; }
// What you said yourself stays, only the guesses change.
export function setType(gear, type) { gear.type = type; for (const [key, value] of Object.entries(usual(gear.kind, type))) if (!isSure(gear, key)) gear[key] = value; }
export const saysPart = (gear, key) => { const field = fieldOf(gear, key), value = valueOf(gear, key); return value === undefined || value === "" ? "" : field.list ? field.list.find(([v]) => v === value)?.[1] ?? "" : field.says ? field.says(value) : String(value); };

// A garage from the older app: what differs from the usual was set by hand, the rest we do not know.
export function fromBefore(gear) { const { mode, label, ...first } = GEAR_KINDS[gear.kind], keys = partsOf(gear).flatMap((one) => one.keys); return { ...first, ...gear, sure: gear.sure ?? keys.filter((key) => gear[key] !== undefined && gear[key] !== first[key]) }; }

// What goes along with a ride: the whole setup of that day. A part that nobody set is in "open", never written as if it were known.
export function setupOf(gear) {
  const known = {}, open = []; for (const { keys } of partsOf(gear)) for (const key of keys) if (isSure(gear, key)) known[key] = gear[key]; else open.push(key);
  return { v: 1, kind: gear.kind, type: gear.type ?? null, name: gear.name, known, open };
}
export const gearOf = (setup, id) => ({ ...GEAR_KINDS[setup.kind], ...usual(setup.kind, setup.type), ...setup.known, id, kind: setup.kind, type: setup.type, name: setup.name });

// ---------------------------------------------------------------- how it feels

const within = (low, value, high) => Math.max(low, Math.min(high, value));

// How much shake reaches you compared with an average setup (1). A rough assumption to start with; your rides correct it per thing.
export function feel(gear) {
  if (!gear) return 1;
  if (NO_WHEELS.includes(gear.kind)) return 0.4;
  if (gear.kind === "bike") return within(0.4, 0.8 * (37 / gear.tyre) ** 0.4 * (gear.air ? 1 : 1.35) * (gear.suspension ? 0.85 : 1), 1.8);
  if (gear.kind === "scooter" || gear.kind === "escooter") return within(0.5, 0.95 * (200 / gear.wheel) ** 0.5 * (gear.air ? 0.75 : 1) * (gear.suspension ? 0.88 : 1), 1.8);
  return within(0.5, (60 / gear.wheel) ** 0.7 * (1 + (gear.hardness - 78) / 80), 1.8);
}
export function describeGear(gear) {
  if (gear.kind === "shoes") return TYPES.shoes[gear.type]?.[0] ?? "";
  if (gear.kind === "surfboard") return feet(valueOf(gear, "long")) + ", " + TYPES.surfboard[typeOf(gear)][0].toLowerCase();
  const tyres = (gear.air ? "air tyres" : "solid rubber tyres") + (gear.suspension ? ", suspension" : "");
  if (gear.kind === "bike") return gear.tyre + " mm " + tyres;
  if (gear.kind === "scooter" || gear.kind === "escooter") return gear.wheel + " mm wheels, " + tyres;
  return gear.wheel + " mm wheels, " + gear.hardness + "A";
}
// Small hard wheels stop dead on loose stones. A suggestion, which you can always switch off.
export function suggestedLimits(gear) { if (!gear || GEAR_KINDS[gear.kind].mode !== "skate") return {}; return gear.wheel < 65 ? { unpaved: true, rough: 8 } : { unpaved: true }; }

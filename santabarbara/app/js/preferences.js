// Your preferences: what you can choose, and where each way of travelling starts.
//
// Every slider runs from -10 (avoid) through 0 (do not care) to 10 (prefer). "Never" is separate:
// a slider makes a street longer in the eyes of the route planner, a never takes it off the map.

export const MODES = {
  skate: { label: "Skate", speed: 3.6 },   // metres per second
  walk: { label: "Walk", speed: 1.35 },
  bike: { label: "Bike", speed: 4.7 },
};

export const SLIDERS = [
  { id: "cars", label: "Near cars", modes: ["skate", "walk", "bike"], help: "Busy and fast roads count most" },
  { id: "sidewalk", label: "Sidewalks and footpaths", modes: ["skate", "walk"] },
  { id: "bikeway", label: "Bike paths and lanes", modes: ["skate", "bike"] },
  { id: "road", label: "On the road itself", modes: ["skate", "bike"] },
  { id: "crossings", label: "Crossing busy roads", modes: ["skate", "walk", "bike"], noPrefer: true, help: "Counts half at traffic lights" },
  { id: "light", label: "Streets with light", modes: ["skate", "walk", "bike"] },
  { id: "green", label: "Green and trees", modes: ["skate", "walk", "bike"] },
];

export const NEVERS = [
  { id: "cars", label: "Roads for cars", modes: ["skate", "bike"], help: "Bike lanes on them count too" },
  { id: "busy", label: "Busy roads", modes: ["skate", "bike"] },
  { id: "dark", label: "Streets without light", modes: ["skate", "walk", "bike"] },
  { id: "unpaved", label: "Unpaved ground", modes: ["skate", "walk", "bike"] },
  { id: "steps", label: "Steps", modes: ["skate", "walk", "bike"] },
];

const NONE = { cars: 0, sidewalk: 0, bikeway: 0, road: 0, crossings: 0, light: 0, green: 0 };
const NO_NEVERS = { cars: false, busy: false, dark: false, unpaved: false, steps: false };

// ground: the roughness you like (0 to 10) and how much it matters (0 to 10).
// limit: never rougher than this; 10 means no limit. detour: how much longer a route may be, in %.
export const SKATE_LEVELS = {
  beginner: { label: "Beginner", about: "Away from cars, on smooth ground",
    sliders: { ...NONE, cars: -9, sidewalk: 3, bikeway: 6, crossings: -7, light: 2 },
    ground: { target: 2, matters: 8 }, limit: 7, detour: 60, never: { ...NO_NEVERS, busy: true, unpaved: true } },
  comfortable: { label: "Comfortable", about: "Calm streets are fine, busy ones rather not",
    sliders: { ...NONE, cars: -5, bikeway: 4, crossings: -3 },
    ground: { target: 2, matters: 7 }, limit: 8, detour: 40, never: { ...NO_NEVERS, unpaved: true } },
  experienced: { label: "Experienced", about: "Cars are no problem, smooth ground is what counts",
    sliders: { ...NONE, bikeway: 1 },
    ground: { target: 2, matters: 6 }, limit: 8.5, detour: 25, never: { ...NO_NEVERS, unpaved: true } },
};

const fromLevel = (level) => {
  const { sliders, ground, limit, detour, never } = SKATE_LEVELS[level];
  return structuredClone({ level, sliders, ground, limit, detour, never });
};

export function firstPreferences(mode, level = "comfortable") {
  if (mode === "skate") return fromLevel(level);
  if (mode === "walk") {
    return { sliders: { ...NONE, cars: -3, sidewalk: 4, green: 3, crossings: -2 },
      ground: { target: 3, matters: 0 }, limit: 10, detour: 30, never: { ...NO_NEVERS } };
  }
  return { sliders: { ...NONE, cars: -4, bikeway: 6, crossings: -2 },
    ground: { target: 3, matters: 3 }, limit: 10, detour: 30, never: { ...NO_NEVERS } };
}

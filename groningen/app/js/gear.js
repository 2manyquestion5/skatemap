// What you ride on, and how much of the street you feel through it.
//
// feel() says how much shake reaches you compared with an average setup (1). Small, hard wheels
// give more, big soft tyres less. The numbers are a rough assumption to start with. For shake that
// was measured, roughness.js corrects them per piece of gear as soon as your rides show how far off
// they are.

export const GEAR_KINDS = {
  skateboard: { mode: "skate", label: "Skateboard", wheel: 53, hardness: 99 },
  cruiser: { mode: "skate", label: "Cruiser", wheel: 60, hardness: 78 },
  longboard: { mode: "skate", label: "Longboard", wheel: 70, hardness: 80 },
  inline: { mode: "skate", label: "Inline skates", wheel: 80, hardness: 84 },
  bike: { mode: "bike", label: "Bike", tyre: 37, air: true, suspension: false },
  shoes: { mode: "walk", label: "On foot" },
};

export const FIRST_GEAR = [
  { id: "gear-skate", name: "My skateboard", kind: "skateboard", wheel: 53, hardness: 99 },
  { id: "gear-bike", name: "My bike", kind: "bike", tyre: 37, air: true, suspension: false },
  { id: "gear-walk", name: "On foot", kind: "shoes" },
];

const within = (low, value, high) => Math.max(low, Math.min(high, value));

export function feel(gear) {
  if (!gear) return 1;
  if (gear.kind === "shoes") return 0.4;
  if (gear.kind === "bike") {
    return within(0.4, 0.8 * (37 / gear.tyre) ** 0.4 * (gear.air ? 1 : 1.35) * (gear.suspension ? 0.85 : 1), 1.8);
  }
  return within(0.5, (60 / gear.wheel) ** 0.7 * (1 + (gear.hardness - 78) / 80), 1.8);
}

export function describeGear(gear) {
  if (gear.kind === "shoes") return "";
  if (gear.kind === "bike") {
    return gear.tyre + " mm " + (gear.air ? "air tyres" : "solid rubber tyres") + (gear.suspension ? ", suspension" : "");
  }
  return gear.wheel + " mm wheels, " + gear.hardness + "A";
}

// Small hard wheels stop dead on loose stones. A suggestion, which you can always switch off.
export function suggestedLimits(gear) {
  if (!gear || GEAR_KINDS[gear.kind].mode !== "skate") return {};
  return gear.wheel < 65 ? { unpaved: true, rough: 8 } : { unpaved: true };
}

// Understands a question by its words, without sending it anywhere. It finds a subject, conditions and a place, and it always tells which
// words it did not use. What our sources cannot answer it says plainly.

const NOT = [
  [/\b(cheap|cheapest|affordable|budget|price|prices|expensive|free food)\b/, "prices"], [/\b(best|good|nice|nicest|top|popular|famous|rated|reviews?)\b/, "what people think of places"],
  [/\b(safe|safest|dangerous|crime|sketchy)\b/, "how safe a place is"], [/\b(crowded|busy now|empty)\b/, "how crowded it is"],
  [/\b(parking|park my car|garage for)\b/, "car parking"], [/\b(litter|trash|dirty|clean)\b/, "litter"],
];
const FILL = new Set("a an the of for to in at on some any me my i is are there where wheres find show see get want need can you please with and or that place places spot spots area nearest closest around here now something somewhere go what which street streets road roads next".split(" "));
export const SUBJECTS = [
  ["event", /\b(events?|concerts?|festivals?|part(y|ies)|tonight)\b/, "Events"],
  ["story", /\b(story|stories|tales?)\b/, "Stories"],
  ["coffee", /\b(coffee|cafes?|espresso|latte)\b/, "Coffee"], ["bakery", /\b(bakery|bakeries|bread|pastry|pastries)\b/, "Bakeries"], ["ice", /\b(ice ?cream|gelato)\b/, "Ice cream"], ["drinks", /\b(bars?|pubs?|beers?|drinks?|cocktails?)\b/, "Drinks"],
  ["groceries", /\b(groceries|grocery|supermarkets?)\b/, "Groceries"], ["skateshop", /\bskate ?(board )?shops?\b/, "Skate shops"], ["repair", /\b(bike|bicycle)? ?(repair|fix|fixit|pump)( stations?)?\b/, "Bike repair"], ["bikeshare", /\b(bike ?share|shared bikes?|rent(al)? (a )?bikes?|bike rental|bcycle|ov-?fiets)\b/, "Shared bikes"], ["bikeshop", /\b(bike|bicycle) shops?\b/, "Bike shops"],
  ["toilet", /\b(bathrooms?|toilets?|restrooms?|wc)\b/, "Toilets"], ["water", /\b(drinking water|water fountains?|water taps?|water|refill)\b/, "Drinking water"], ["bus", /\b(bus|buses|bus stops?)\b/, "Bus stops"], ["plane", /\b(planes?|airplanes?|aeroplanes?|aircraft|flights?)\b/, "Planes"], ["train", /\b(trains?|metro|railway)\b/, "Trains"],
  ["skatepark", /\bskate ?parks?\b/, "Skateparks"], ["ledge", /\bledges?\b/, "Ledges"], ["hill", /\b(hills?|downhill|bombing)\b/, "Hills"], ["stairs", /\b(stairs?|stair ?sets?)\b/, "Stairs"], ["skate", /\b(skate|skating|skateboard(ing)?)( spots?)?\b/, "Skate spots"],
  ["playground", /\bplaygrounds?\b/, "Playgrounds"], ["beach", /\b(beach|beaches)\b/, "Beaches"], ["park", /\b(parks?|gardens?|green)\b/, "Parks"], ["museum", /\b(museums?|galler(y|ies))\b/, "Museums and galleries"], ["art", /\b(murals?|art|artworks?|sculptures?|statues?)\b/, "Art outside"],
  ["old", /\b(old|oldest|historic(al)?|landmarks?|history)( buildings?| houses?)?\b/, "Landmarks"], ["view", /\b(views?|viewpoints?|sunset|lookout)\b/, "Views"], ["stage", /\b(theat(er|re)s?|cinemas?|movies?)\b/, "Theaters and cinemas"], ["library", /\b(library|libraries)\b/, "Libraries"], ["market", /\bmarkets?\b/, "Markets"],
  ["sit", /\b(bench(es)?|sit|sitting)( down)?\b/, "Places to sit"], ["todo", /\b(things? to do|to do|sights?|sightseeing|explore|bored|fun)\b/, "Things to do"], ["food", /\b(food|eat|eating|restaurants?|lunch|dinner|breakfast|hungry|snacks?)\b/, "Food"], ["shop", /\b(shops?|shopping|stores?)\b/, "Shops"],
];
const HOW = [["shady", /\b(shady|shade|shaded)\b/], ["quiet", /\b(quiet|calm|peaceful)\b/], ["score", /\b(good condition|good pavement|well paved|new asphalt|condition)\b/], ["smooth", /\bsmooth(est)?\b/]];
const STREET = /\b(streets?|roads?|walk|ride|avenue|route|way)\b/;

// { subject, how: [], open, where: null | "me" | "way" | {near: text} | {in: text}, go, cannot: [], left: [] }, or null when no word is known.
export function understand(text, { cuisines, trees, hood }) {
  let q = " " + text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[?!.,'’]/g, "").replace(/\s+/g, " ").trim() + " "; const out = { subject: null, title: "", how: [], open: false, where: null, go: false, cannot: [], left: [] };
  const take = (what) => { const hit = q.match(what); if (!hit) return null; q = q.replace(what, " ").replace(/\s+/g, " "); return hit; };
  const smoothOne = /\b(good condition|good pavement)\b/.test(q); for (const [test, name] of NOT) if (!(smoothOne && test.test("good")) && take(test)) out.cannot.push(name);
  if (take(/\b(open now|open|still open)\b/)) out.open = true;
  if (take(/\b(on|along) (the|my) (way|route)\b/)) out.where = "way"; else if (take(/\b(near me|nearby|close by|close to me|around me|around here|near here|here)\b/)) out.where = "me";
  const to = q.match(/\b(?:way|route|walk|ride|path|go|take me|bring me|get) to( the| a)? (.+?) $/); if (to) { out.go = true; out.to = to[2].trim(); q = q.replace(to[0], " "); }
  if (!out.where) { const near = q.match(/\b(near|by|close to|next to|around|beside)( the| a)? (.+?) $/); if (near) { out.where = { near: near[3].trim() }; q = q.replace(near[0], " "); } else { const within = q.match(/\bin( the)? (.+?) $/), found = within && hood(within[2].trim()); if (found) { out.where = { in: found }; q = q.replace(within[0], " "); } } }
  for (const [name, test] of HOW) if (take(test)) out.how.push(name);
  if (out.to) out.subject = "go";
  else if (out.how.length && take(STREET)) out.subject = "street";
  if (!out.subject) for (const [id, test, title] of SUBJECTS) if (take(test)) { out.subject = id; out.title = title; break; }
  if (!out.subject || out.subject === "food") for (const word of q.trim().split(" ")) { const one = word.replace(/s$/, ""), hit = one === "taco" ? "taco" : one.length > 3 && cuisines.has(one) ? one : one.length > 3 && cuisines.has(word) ? word : null; if (hit) { out.subject = "cuisine"; out.cuisine = hit; out.title = word[0].toUpperCase() + word.slice(1); q = q.replace(" " + word + " ", " "); break; } }
  if (!out.subject) { const rest = q.trim().split(" ").filter((w) => !FILL.has(w) && w !== "tree" && w !== "trees").join(" "), hit = rest.length > 3 ? trees(rest.replace(/s$/, "")) : null; if (hit) { out.subject = "tree"; out.tree = hit; out.title = hit.name; q = " "; } }
  if (!out.subject && out.how.length) out.subject = "street";
  out.left = q.trim().split(" ").filter((word) => word && !FILL.has(word));
  return out.subject || out.cannot.length ? out : null;
}

// What a tree looks like on a day of the year, by its kind, and an estimate of the leaves that lie under it.
//
// These are usual dates for a kind of tree in a kind of climate, not a measurement of this tree. A warm autumn moves everything by weeks.
// Everything that comes out of this file is shown as "estimated".

const DAY = 86400000;
export const dayOf = (date) => Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 1)) / DAY);

// form: 0 round, 1 cone, 2 narrow, 3 palm. green: day the leaves start, day they are full. fall: first day, day most have gone, last day. bloom: from, to, colour. much: leaves on the ground compared with a usual tree.
const T = (green, fall, more = {}) => ({ green, fall, form: 0, much: 1, ...more }), EVER = (more = {}) => ({ ever: true, form: 0, much: 0.25, ...more });
const NL = [
  [/^quercus ilex|^ilex|^taxus|^buxus|^prunus lauro|^prunus lusi/i, EVER()], [/^(pinus|cedrus)/i, EVER({ much: 0.2 })], [/^(picea|abies|thuja|chamaecyparis|cupress|sequoia|juniperus|tsuga|pseudotsuga)/i, EVER({ form: 1, much: 0.1 })],
  [/^(larix|metasequoia|taxodium)/i, T([100, 125], [295, 318, 335], { form: 1, gold: "#c98f2c", much: 0.5 })], [/^ginkgo/i, T([108, 135], [300, 312, 325], { gold: "#e8c22e" })],
  [/^quercus/i, T([115, 140], [300, 325, 350], { gold: "#a8692c", much: 1.2 })], [/^fraxinus/i, T([122, 148], [280, 300, 318], { gold: "#b9b04a", much: 0.7 })], [/^tilia/i, T([102, 128], [275, 300, 320], { gold: "#d3b43a" })],
  [/^alnus/i, T([95, 122], [300, 322, 340], { gold: "#6f7a3a", much: 0.7 })], [/^betula/i, T([98, 122], [278, 305, 325], { gold: "#dcbb3b", much: 0.6 })], [/^acer platanoides/i, T([104, 128], [285, 305, 322], { gold: "#dd9a2a", bloom: [95, 112, "#c9d36a"] })],
  [/^acer/i, T([104, 128], [283, 305, 323], { gold: "#cf9a35" })], [/^platanus/i, T([112, 142], [290, 322, 352], { gold: "#a98345", much: 1.4 })], [/^salix/i, T([82, 108], [298, 324, 345], { gold: "#b7ae4c", much: 0.8 })], [/^populus/i, T([100, 128], [278, 305, 325], { gold: "#d8b93c", much: 1.2 })],
  [/^(fagus|carpinus)/i, T([108, 130], [300, 325, 355], { gold: "#b86f2f", much: 0.9 })], [/^aesculus/i, T([92, 116], [262, 290, 312], { gold: "#a8702f", bloom: [122, 142, "#f3e6da"], much: 1.4 })], [/^robinia/i, T([128, 150], [280, 302, 320], { gold: "#cdbb52", bloom: [145, 162, "#f4f0df"], much: 0.5 })],
  [/^ulmus/i, T([100, 124], [285, 308, 326], { gold: "#cdae3c", much: 0.8 })], [/^liquidambar/i, T([112, 138], [295, 325, 350], { gold: "#a5302b" })], [/^(prunus|malus|pyrus)/i, T([100, 122], [285, 312, 335], { gold: "#c0532c", bloom: [90, 118, "#f3c6d3"], much: 0.6 })],
  [/^magnolia/i, T([110, 132], [290, 312, 330], { gold: "#b08d3c", bloom: [82, 106, "#eccbd8"] })], [/^(crataegus|sorbus|amelanchier)/i, T([98, 120], [280, 305, 325], { gold: "#bf5a2c", bloom: [120, 142, "#f5f1e8"], much: 0.5 })],
];
const CA = [
  [/^(washingtonia|phoenix|syagrus|arecastrum|archontophoenix|trachycarpus|brahea|butia|chamaerops|howea|livistona|roystonea|caryota|jubaea|ravenea|cordyline|dracaena|yucca)/i, EVER({ form: 3, much: 0.1 })],
  [/^(quercus agrifolia|quercus ilex|quercus suber|quercus virginiana)/i, EVER({ much: 0.4, sheds: [60, 100, 130] })], [/^quercus/i, T([70, 100], [320, 345, 365], { gold: "#9a6a35" })],
  [/^(eucalyptus|corymbia|lophostemon|tristania|melaleuca|callistemon)/i, EVER({ much: 0.6, form: 2 })], [/^(pinus|cedrus)/i, EVER({ much: 0.35 })], [/^(cupress|hesperocyparis|juniperus|sequoia|araucaria|calocedrus|thuja|picea|abies|podocarpus)/i, EVER({ form: 1, much: 0.1 })],
  [/^jacaranda/i, T([150, 185], [60, 95, 125], { gold: "#c9b24a", bloom: [130, 185, "#8d79d6"], much: 0.8 })], [/^(ficus|magnolia grandiflora|cinnamomum|olea|schinus|ceratonia|pittosporum|laurus|metrosideros|brachychiton|tabebuia|grevillea|stenocarpus|acacia|geijera|rhus|umbellularia|arbutus|syzygium|eriobotrya|citrus|persea|macadamia|agonis|nerium|heteromeles|hymenosporum|tipuana|spathodea|markhamia|harpephyllum|maytenus|xylosma|ligustrum|photinia)/i, EVER({ much: 0.4 })],
  [/^platanus/i, T([60, 95], [315, 345, 372], { gold: "#a98345", much: 1.4 })], [/^liquidambar/i, T([70, 100], [320, 352, 380], { gold: "#a5302b" })], [/^(lagerstroemia)/i, T([85, 115], [310, 335, 355], { gold: "#c0532c", bloom: [185, 260, "#d9699b"], much: 0.4 })],
  [/^ginkgo/i, T([80, 110], [320, 335, 350], { gold: "#e8c22e" })], [/^(prunus|malus|pyrus)/i, T([60, 90], [320, 345, 370], { gold: "#b0402c", bloom: [35, 70, "#f3d3dc"], much: 0.6 })], [/^(bauhinia|erythrina|ceiba|chorisia)/i, T([95, 130], [10, 40, 75], { gold: "#b7ae4c", bloom: [40, 110, "#d86f9d"], much: 0.6 })],
  [/^(ulmus|fraxinus|koelreuteria|robinia|gleditsia|celtis|zelkova|pistacia|albizia|acer|betula|alnus|populus|salix|tilia|juglans|morus)/i, T([65, 95], [315, 342, 365], { gold: "#cf9a35" })],
];
const USUAL = { nl: T([105, 130], [285, 308, 328], { gold: "#c9993a" }), us: EVER({ much: 0.4 }) };
const memory = new Map();
export function habit(latin, country) {
  const key = country + latin; if (!memory.has(key)) { const hit = (country === "nl" ? NL : CA).find(([test]) => test.test(latin ?? "")); memory.set(key, { ...(hit?.[1] ?? USUAL[country]), known: !!hit }); } return memory.get(key);
}
const slope = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };
// The part of its leaves that a tree has lost by this day. The year goes round: day 372 is 7 January.
function lost(one, day) {
  const [a, b, c] = one.fall ?? one.sheds ?? []; if (a === undefined) return 0; let d = day; if (c > 365 && day < a - 120) d += 365;
  return d <= b ? 0.6 * slope(a, b, d) : 0.6 + 0.4 * slope(b, c, d);
}
// leaf: 0 bare to 1 full, turn: how far the colour has changed, bloom: how much blossom.
export function looks(one, day) {
  if (one.ever) return { leaf: 1, turn: 0, bloom: 0 };
  const [a, b] = one.green, [from, most, end] = one.fall; let leaf;
  if (from > b) { const d = end > 365 && day < a ? day + 365 : day; leaf = d < a ? 0 : d < b ? slope(a, b, d) : 1 - lost(one, d); }   // out in spring, off in autumn
  else leaf = day >= a ? slope(a, b, day) : 1 - lost(one, day);                                                                        // keeps its leaves over the winter, like a jacaranda
  const d = end > 365 && day < 60 ? day + 365 : day, turn = d > from - 22 && d < end + 20 ? slope(from - 22, most - 8, d) : 0;
  return { leaf, turn, bloom: one.bloom ? Math.min(slope(one.bloom[0], one.bloom[0] + 8, day), 1 - slope(one.bloom[1] - 8, one.bloom[1], day)) : 0 };
}
// How many leaves lie under it, compared with everything it drops in a year. They blow away, rot or are swept: half is gone after HALF days, a guess.
export const HALF = 10;
export function lying(one, day) {
  if (one.ever && !one.sheds) return 0.06 * one.much; let sum = 0;
  for (let back = 0; back < 90; back += 3) { const d = (day - back + 365) % 365, fallen = Math.max(0, lost(one, d) - lost(one, (d + 362) % 365)); if (fallen < 0.5) sum += fallen * 0.5 ** (back / HALF); }
  return Math.min(1, sum) * one.much + (one.ever ? 0.05 : 0);
}
export const inWords = (much) => (much < 0.06 ? "hardly any leaves" : much < 0.25 ? "some leaves" : much < 0.6 ? "many leaves" : "a thick layer of leaves");
export function treeSays(one, day) {
  const { leaf, turn, bloom } = looks(one, day); if (one.form === 3) return "A palm, green all year"; if (bloom > 0.3) return "Probably in bloom now"; if (one.ever) return "Green all year";
  if (leaf < 0.08) return "Bare now"; if (one.fall && turn > 0.4) return "Changing colour and losing leaves"; return leaf < 0.7 && day < 200 ? "New leaves are coming out" : "In leaf";
}

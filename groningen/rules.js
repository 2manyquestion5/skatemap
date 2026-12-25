// What may come on board, per company, with the page where we read it. seen: false means that we only saw it in a search result, not on the page itself.
// Nothing found is written down as nothing found.
export const RULES = {
  Qbuzz: { board: null, bike: ["no", "A normal bike may not come on the bus."], fold: ["yes", "A folded folding bike may, if there is room. The driver decides."], url: "https://www.qbuzz.nl/veelgestelde-vragen/12/35557673408669", seen: true },
  NS: { board: ["maybe", "Boards are not named. Hand luggage may be 85 cm at most, so a longer board can be refused."], bike: ["yes", "A bike needs its own ticket (€ 8.50) and may not come along on weekdays from 6:30 to 9:00 and from 16:00 to 18:30."], fold: ["yes", "A folded folding bike is free, all day."], url: "https://www.ns.nl/en/travel/on-the-train/bikes-on-the-train", seen: true },
  Arriva: { board: null, bike: ["yes", "A bike needs its own ticket (€ 4.74) and a free place. On weekdays only before 6:30 and after 9:00; other sites say not from 16:00 to 18:30 either."], fold: ["yes", "A folded folding bike is free."], url: "https://product.arriva.nl/eticket/t?ticket_type_id=160", seen: true },
  "Long Beach Transit": { board: ["maybe", "You may not ride a board at stops or on the bus. If you may carry one is not written down."], bike: ["yes", "Bikes go on the rack at the front of the bus."], fold: null, url: "https://ridelbt.com/basics/", seen: true },
  Metro: { board: ["yes", "You may carry a board, not ride it."], bike: ["yes", "Bikes may come on the train."], fold: ["yes", "Folded, they may come on the train."], url: "https://www.metro.net/riding/bikes-on-metro/", seen: false },
  "Santa Barbara MTD": { board: ["yes", "Hold your board, or put it on the floor with the wheels up."], bike: ["yes", "Bikes go on the rack outside, two or three on most buses. Not inside."], fold: ["yes", "A folding bike may come inside if you hold it."], url: "https://sbmtd.gov/plan-your-trip/getting-around/", seen: false },
};
export const ruleOf = (by) => Object.entries(RULES).find(([name]) => (name.length < 4 ? plain(by) === plain(name) : name !== "Metro" && plain(by).includes(plain(name))) || (name === "Santa Barbara MTD" && /mtd|santa barbara metropolitan/i.test(by)) || (name === "Metro" && /metro|lacmta/i.test(by)))?.[1] ?? null;
const plain = (s) => String(s).toLowerCase();

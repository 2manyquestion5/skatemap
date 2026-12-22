// Finding an address or a place, inside the downloaded pack. What you type goes nowhere.

const plain = (text) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();

// How well a name fits what was typed: 0 is exact, 9 is not at all.
function fit(name, asked) {
  if (name === asked) return 0;
  if (name.startsWith(asked)) return 1;
  if (name.includes(" " + asked)) return 2;
  return name.includes(asked) ? 3 : 9;
}

export class Search {
  constructor(pack) {
    this.streets = pack.addresses.map(([street, town, lng, lat, flat]) => ({ street, town, lng, lat, flat, key: plain(street) }));
    const { places, settlements } = pack.places;
    const at = (table, i) => [table.lon[i] / 1e6, table.lat[i] / 1e6];
    this.places = [
      ...places.kind.map((about, i) => ({ about, point: at(places, i),
        name: places.name[i] ?? (places.sport[i]?.includes("skateboard") ? "Skate spot" : null) })),
      ...settlements.name.map((name, i) => ({ name, about: "part of town", point: at(settlements, i) })),
    ].filter((place) => place.name).map((place) => ({ ...place, key: plain(place.name) }));
  }

  // Up to eight answers: { name, about, point }
  find(text) {
    const asked = plain(text).replace(/,/g, " ").replace(/\s+/g, " ");
    if (asked.length < 2) return [];
    const [, streetPart, number] = asked.match(/^(.*?)(?: (\d+ ?[a-z0-9-]*))?$/);
    const found = [];
    for (const place of this.places) {
      const score = fit(place.key, asked);
      if (score < 9) found.push([score + 0.5, place]);
    }
    for (const street of this.streets) {
      const score = Math.min(fit(street.key, streetPart), fit(street.key, asked));
      if (score < 9) found.push([score, this.#address(street, number?.replace(" ", ""))]);
    }
    return found.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length).slice(0, 8).map(([, place]) => place);
  }

  #address({ street, town, lng, lat, flat }, number) {
    const at = (k) => [(lng + flat[k + 1]) / 1e6, (lat + flat[k + 2]) / 1e6];
    let nearest = -1;
    for (let k = 0; number && k < flat.length; k += 3) {
      if (plain(flat[k]) === number) return { name: street + " " + flat[k], about: town, point: at(k) };
      if (nearest < 0 && parseInt(flat[k], 10) === parseInt(number, 10)) nearest = k;
    }
    if (nearest >= 0) return { name: street + " " + flat[nearest], about: town, point: at(nearest) };
    const middle = Math.floor(flat.length / 6) * 3;
    return { name: street, about: town, point: at(middle) };
  }
}

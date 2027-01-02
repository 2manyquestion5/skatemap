"""What moves by a timetable: python make/moving.py <city> [folder of the city] [--open]. make/renew.py does this for all cities.
--open: only what may go online, so no trains in California (make/online/terms.md).

    pack/trains.json   every train through the city: its line on the map, its stops and times
    pack/stops.json    bus stops with their lines, and pack/trips.json where a bus is going

Sources: OVapi (Groningen, CC0, shapes ODbL), Santa Barbara MTD, Amtrak, Long Beach Transit, LA Metro, Pasadena Transit, LADOT, Foothill Transit. Where a train is between two stops is worked out from the times."""
import csv
import datetime
import json
import sys
import zipfile
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy
import pandas
import shapely
from pyproj import Transformer

from cities import CITIES, HERE
from timetable import CLOSED, DAYS, FEEDS, feed, mark_of

OVAPI, (MTD, AMTRAK), (LBT, METRO) = FEEDS["groningen"][0][0], [one[0] for one in FEEDS["santa-barbara"]], [one[0] for one in FEEDS["long-beach"]]
EDGE = 2500


class Moving:
    def __init__(self, city: str, folder: Path):
        self.city, self.folder = city, folder
        index = json.loads((self.folder / "index.json").read_text(encoding="utf-8"))
        ox, oy = index["corner"]
        west, top, east, low = index["box"]
        self.box = (ox + west, oy - low, ox + east, oy - top)
        self.turn = Transformer.from_crs(4326, CITIES[city]["crs"], always_xy=True)
        self.back = Transformer.from_crs(CITIES[city]["crs"], 4326, always_xy=True)
        self.today = datetime.datetime.now(ZoneInfo(CITIES[city]["zone"])).date()
        self.days = [self.today + datetime.timedelta(n) for n in range(DAYS)]

    def save(self, name: str, content) -> None:
        path = self.folder / "pack" / f"{name}.json"
        path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"  {name}: {path.stat().st_size // 1000} kB", flush=True)

    def open(self, address: str):
        self.file = zipfile.ZipFile(feed(address))
        return lambda name, **more: pandas.read_csv(self.file.open(name), dtype=str, encoding="utf-8-sig", skipinitialspace=True, **more)

    def runs(self, read) -> pandas.Series:
        """Per service the numbers of the days on which it goes."""
        names, found = set(self.file.namelist()), {}
        if "calendar.txt" in names:
            for _, row in read("calendar.txt").iterrows():
                for n, day in enumerate(self.days):
                    if row["start_date"] <= day.strftime("%Y%m%d") <= row["end_date"] and row[day.strftime("%A").lower()] == "1":
                        found.setdefault(row["service_id"], set()).add(n)
        if "calendar_dates.txt" in names:
            number = {day.strftime("%Y%m%d"): n for n, day in enumerate(self.days)}
            dates = read("calendar_dates.txt")
            for service, date, kind in dates.loc[dates["date"].isin(number), ["service_id", "date", "exception_type"]].itertuples(index=False):
                (found.setdefault(service, set()).add if kind == "1" else found.setdefault(service, set()).discard)(number[date])
        return {service: sorted(on) for service, on in found.items() if on}

    def trains(self, address: str, wanted, by: str | None = None) -> None:
        read = self.open(address)
        routes = read("routes.txt").set_index("route_id")
        routes = routes[wanted(routes)]
        runs = self.runs(read)
        trips = read("trips.txt")
        trips = trips[trips["route_id"].isin(routes.index) & trips["service_id"].isin(runs) & trips["shape_id"].notna()].set_index("trip_id")
        points = pandas.concat(part[part["shape_id"].isin(set(trips["shape_id"]))] for part in read("shapes.txt", chunksize=2_000_000))
        x, y = self.turn.transform(points["shape_pt_lon"].astype(float).to_numpy(), points["shape_pt_lat"].astype(float).to_numpy())
        points = points.assign(x=x, y=y, n=points["shape_pt_sequence"].astype(int)).sort_values(["shape_id", "n"])
        west, south, east, north = self.box
        near = shapely.box(west - EDGE, south - EDGE, east + EDGE, north + EDGE)
        lines, shapes, number = {}, [], {}
        for name, group in points.groupby("shape_id"):
            line = shapely.LineString(numpy.column_stack([group["x"], group["y"]]))
            if not line.intersects(shapely.box(west, south, east, north)):
                continue
            xy = shapely.get_coordinates(line)
            far = numpy.concatenate([[0], numpy.cumsum(numpy.hypot(*numpy.diff(xy, axis=0).T))])
            inside = numpy.flatnonzero(shapely.contains_xy(near, xy[:, 0], xy[:, 1]))
            keep = slice(max(0, inside.min() - 1), inside.max() + 2)
            lines[name], number[name] = (line, far[keep.start], far[keep][-1]), len(shapes)
            lon, lat = self.back.transform(xy[keep, 0], xy[keep, 1])
            shapes.append([[round(a, 6), round(b, 6), round(c, 1)] for a, b, c in zip(lon.tolist(), lat.tolist(), far[keep].tolist())])
        trips = trips[trips["shape_id"].isin(lines)]
        stops = read("stops.txt").set_index("stop_id")
        times = pandas.concat(part[part["trip_id"].isin(trips.index)] for part in read("stop_times.txt", chunksize=2_000_000))
        sx, sy = self.turn.transform(stops["stop_lon"].astype(float).to_numpy(), stops["stop_lat"].astype(float).to_numpy())
        spot = dict(zip(stops.index, shapely.points(sx, sy)))
        seconds = lambda text: sum(int(a) * b for a, b in zip(text.split(":"), (3600, 60, 1)))
        out, off = [], []
        for name, group in times.assign(n=times["stop_sequence"].astype(int)).sort_values("n").groupby("trip_id"):
            trip, (line, first, last) = trips.loc[name], lines[trips.at[name, "shape_id"]]
            route = routes.loc[trip["route_id"]]
            rows, least = [], 0.0
            for row in group.itertuples():
                away = float(line.project(spot[row.stop_id]))
                away = least = max(least, away)                      # a stop never lies before the one that came earlier
                off.append(line.distance(spot[row.stop_id]))
                platform = stops["platform_code"].get(row.stop_id) if "platform_code" in stops else None
                rows.append([stops.at[row.stop_id, "stop_name"], round(away), seconds(row.arrival_time), seconds(row.departure_time), platform if isinstance(platform, str) else None])
            keep = [k for k, row in enumerate(rows) if first <= row[1] <= last]
            if not keep and not (rows[0][1] < first and rows[-1][1] > last):
                continue
            a = keep[0] if keep else next(k for k, row in enumerate(rows) if row[1] > last)
            text = lambda value: value if isinstance(value, str) and value else None
            out.append({"r": text(route.get("route_short_name")) or text(route.get("route_long_name")) or "", "by": by or route["agency_id"], "to": text(trip.get("trip_headsign")) or rows[-1][0], "no": text(trip.get("trip_short_name")), "sh": number[trip["shape_id"]], "d": runs[trip["service_id"]],
                        "s": rows[max(0, a - 1):(keep[-1] if keep else a) + 2]})
        print(f"  {len(out)} trains, stops off the line by {numpy.median(off):.0f} m in the middle, {max(off):.0f} m at most", flush=True)
        last = max((max(one["d"]) for one in out), default=-1)
        self.save("trains", {"days": [day.strftime("%Y%m%d") for day in self.days[:last + 1]], "shapes": shapes, "trips": out})

    def buses(self, *addresses: str) -> None:
        """All bus companies of a city together. Stops of two companies stay two stops, because each has its own numbers."""
        stops, lines, known = [], {}, {"heads": [], "routes": {}, "trips": {}}
        for address in addresses:
            mark, (more, colours, trips) = mark_of(self.city, address), self.buses_of(address)
            stops += [{**one, "id": "_".join(mark + part for part in one["id"].split("_"))} for one in more]
            lines = {**colours, **lines}
            start = len(known["heads"])
            known["heads"] += trips["heads"]
            known["routes"] |= {mark + key: one for key, one in trips["routes"].items()}
            known["trips"] |= {mark + key: [line, head + start] for key, (line, head) in trips["trips"].items()}
        self.save("stops", {"until": self.days[-1].strftime("%Y%m%d"), "lines": lines, "stops": stops})
        self.save("trips", known)

    def buses_of(self, address: str) -> tuple[list, dict, dict]:
        read = self.open(address)
        routes = read("routes.txt")
        routes = routes[routes["route_type"].astype(int).isin([3, *range(700, 800)])].set_index("route_id")
        stops = read("stops.txt").dropna(subset=["stop_lat", "stop_lon"])
        x, y = self.turn.transform(stops["stop_lon"].astype(float).to_numpy(), stops["stop_lat"].astype(float).to_numpy())
        west, south, east, north = self.box
        stops = stops[(x > west) & (x < east) & (y > south) & (y < north)].set_index("stop_id")
        runs = self.runs(read)
        trips = read("trips.txt")
        trips = trips[trips["route_id"].isin(routes.index) & trips["service_id"].isin(runs)]
        calls = pandas.concat(part[part["stop_id"].isin(stops.index)] for part in read("stop_times.txt", usecols=["trip_id", "stop_id"], chunksize=2_000_000))
        calls = calls.merge(trips[["trip_id", "route_id"]], on="trip_id")
        trips = trips[trips["trip_id"].isin(set(calls["trip_id"]))]
        name = {key: row["route_short_name"] if isinstance(row["route_short_name"], str) else row["route_long_name"] for key, row in routes.iterrows()}
        colour = {name[key]: "#" + (row["route_color"] if isinstance(row["route_color"], str) else "2a2cff") for key, row in routes.loc[routes.index.isin(set(trips["route_id"]))].iterrows()}
        at = calls.groupby("stop_id")["route_id"].unique()
        clean = lambda text: text.split(", ", 1)[-1] if self.city == "groningen" else text
        out = [{"id": stop, "n": clean(row["stop_name"]), "at": [round(float(row["stop_lon"]), 6), round(float(row["stop_lat"]), 6)], "lines": sorted({name[r] for r in at[stop]}, key=lambda v: (len(v), v))} for stop, row in stops.iterrows() if stop in at.index]
        # Two timetables that follow each other give the same stop two numbers. Both are kept, in one stop.
        merged = {}
        for one in out:
            same = merged.setdefault((one["n"], round(one["at"][0], 4), round(one["at"][1], 4)), one)
            if same is not one:
                same["id"] += "_" + one["id"]
                same["lines"] = sorted({*same["lines"], *one["lines"]}, key=lambda v: (len(v), v))
        out = list(merged.values())
        heads = sorted(set(trips["trip_headsign"].fillna("")))
        number, key = {one: n for n, one in enumerate(heads)}, "realtime_trip_id" if "realtime_trip_id" in trips else "trip_id"
        used = trips.dropna(subset=[key])
        known = {"heads": heads, "routes": {r: name[r] for r in set(trips["route_id"])}, "trips": {row[0]: [name[row[1]], number[row[2] if isinstance(row[2], str) else ""]] for row in used[[key, "route_id", "trip_headsign"]].itertuples(index=False)}}
        print(f"  {len(out)} stops, {len(used)} trips")
        return out, {line: dark(one) for line, one in colour.items()}, known


def dark(colour: str) -> str:
    """White letters stand on it, so a light line colour is made darker."""
    rgb = [int(colour[k:k + 2], 16) for k in (1, 3, 5)]
    light = (rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11) / 255
    return "#" + "".join(f"{round(v * min(1, .52 / max(light, .01))):02x}" for v in rgb)


if __name__ == "__main__":
    words = [one for one in sys.argv[1:] if one != "--open"]
    made = Moving(words[0], Path(words[1]).resolve() if len(words) > 1 else HERE / "cities" / words[0])
    if "--open" in sys.argv and made.city != "groningen":
        (made.folder / "pack" / "trains.json").unlink(missing_ok=True)
        made.buses(*[one[0] for one in FEEDS[made.city] if not one[0].startswith(CLOSED)])
    elif made.city == "groningen":
        made.trains(OVAPI, lambda r: r["route_type"] == "2")
        made.buses(OVAPI)
    elif made.city == "santa-barbara":
        made.trains(AMTRAK, lambda r: r["route_type"] == "2", "AMTK")
        made.buses(MTD)
    elif made.city == "long-beach":
        made.trains(METRO, lambda r: r["route_long_name"].str.contains("A Line"), "METRO")
        made.buses(LBT)
    else:
        # Metrolink also stops at Union Station, but its timetable does not say along which line a train drives.
        made.trains(METRO, lambda r: r["route_type"].isin(["0", "1"]), "METRO")
        made.buses(*[one for one in (one[0] for one in FEEDS[made.city]) if one != METRO])

"""The timetable to plan with: python make/timetable.py <city> [folder of the city] [--open]. make/renew.py does this for all cities.
--open: only what may go online, so without Amtrak, LA Metro and Pasadena Transit (make/online/terms.md).

    pack/transit.json      stops, lines, and for every trip inside the drawn city on which days and at what time it goes
    pack/transit-ids.json  which trip has which number in the live feed. Only server.py reads it

Needs only pandas, so that it can also run on a timer online (make/online/timetables.yml).
Sources: OVapi (Groningen: Qbuzz, NS, Arriva; CC0, shapes ODbL), Santa Barbara MTD, Amtrak, Long Beach Transit, LA Metro (bus only in Pasadena and downtown LA), Pasadena Transit, LADOT, Foothill Transit."""
import datetime
import json
import math
import re
import shutil
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas

HERE = Path(__file__).resolve().parents[1]
DAYS = 42          # at most 51: the days of a trip are one number, and a browser counts exactly up to 53 bits
FEEDS = {
    "groningen": [("https://gtfs.ovapi.nl/nl/gtfs-nl.zip", None)],
    "santa-barbara": [("https://www.sbmtd.gov/google_transit/feed.zip", None), ("https://content.amtrak.com/content/gtfs/GTFS.zip", lambda r: r["route_type"] == "2")],
    "long-beach": [("https://rapid.nationalrtap.org/GTFSFileManagement/UserUploadFiles/14866/google_transit.zip", None), ("https://gitlab.com/LACMTA/gtfs_rail/raw/master/gtfs_rail.zip", None)],
    # The first company is the one whose live places we can read, if any. The numbers of the others get a mark in front, so they never mix.
    "pasadena": [("https://rt.pasadenatransit.net/rtt/public/utility/gtfs.aspx", None), ("https://gitlab.com/LACMTA/gtfs_bus/raw/master/gtfs_bus.zip", None), ("https://gitlab.com/LACMTA/gtfs_rail/raw/master/gtfs_rail.zip", None), ("https://foothilltransit.rideralerts.com/myStop/GTFS-Zip.ashx", None)],
    "downtown-la": [("https://gitlab.com/LACMTA/gtfs_bus/raw/master/gtfs_bus.zip", None), ("https://gitlab.com/LACMTA/gtfs_rail/raw/master/gtfs_rail.zip", None), ("https://ladotbus.com/gtfs", None), ("https://foothilltransit.rideralerts.com/myStop/GTFS-Zip.ashx", None)],
}
CLOSED = ("https://content.amtrak.com/", "https://gitlab.com/LACMTA/", "https://rt.pasadenatransit.net/")          # not allowed on a website, or not known
LOCAL = HERE.parents[2] / "harvester" / "data" / "groningen" / "downloads" / "gtfs.zip"      # 230 MB, already on this computer


def feed(address: str) -> Path:
    """A timetable file, downloaded at most twice a day. The Dutch one of 230 MB is taken from the harvester when that one is less than a week old."""
    if address == FEEDS["groningen"][0][0] and LOCAL.exists() and time.time() - LOCAL.stat().st_mtime < 7 * 86400:
        return LOCAL
    kept = Path(tempfile.gettempdir()) / "atlas-timetables" / re.sub(r"\W+", "-", address)
    if not kept.exists() or time.time() - kept.stat().st_mtime > 12 * 3600:
        kept.parent.mkdir(exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "open-data-client"}), timeout=300) as answer, open(kept.with_suffix(".new"), "wb") as out:
            shutil.copyfileobj(answer, out)
        kept.with_suffix(".new").replace(kept)
    return kept


def mark_of(city: str, address: str) -> str:
    """What stands in front of the numbers of a company, so that those of two companies never mix. Nothing for the first one."""
    n = [one[0] for one in FEEDS[city]].index(address)
    return f"{n}-" if n else ""


seconds = lambda text: sum(int(a) * b for a, b in zip(text.split(":"), (3600, 60, 1)))


def kind_of(route_type: str) -> str:
    n = int(route_type)
    return "train" if n == 2 or 100 <= n < 200 else "tram" if n in (0, 1) or 400 <= n < 500 or 900 <= n < 1000 else "boat" if n == 4 or 1000 <= n < 1100 else "bus"


def dark(colour) -> str:
    """White letters stand on it, so a light line colour is made darker."""
    colour = "#" + (colour if isinstance(colour, str) and len(colour) == 6 else "2a2cff")
    rgb = [int(colour[k:k + 2], 16) for k in (1, 3, 5)]
    light = (rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11) / 255
    return "#" + "".join(f"{round(v * min(1, .52 / max(light, .01))):02x}" for v in rgb)


def thinner(points: list, least: float) -> list:
    """The same line with fewer points: nothing moves more than so many metres (Douglas-Peucker)."""
    flat, keep, todo = [(x * math.cos(math.radians(points[0][1])) * 111320, y * 111320) for x, y in points], {0, len(points) - 1}, [(0, len(points) - 1)]
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = flat[a], flat[b]
        dx, dy = bx - ax, by - ay
        size, most, at = dx * dx + dy * dy or 1, least, None
        for k in range(a + 1, b):
            t = max(0, min(1, ((flat[k][0] - ax) * dx + (flat[k][1] - ay) * dy) / size))
            off = math.hypot(flat[k][0] - ax - dx * t, flat[k][1] - ay - dy * t)
            if off > most:
                most, at = off, k
        if at:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [points[k] for k in sorted(keep)]


class Timetable:
    def __init__(self, city: str, folder: Path):
        self.city, self.folder = city, folder
        index = json.loads((folder / "index.json").read_text(encoding="utf-8"))
        west, top, east, low = index["box"]
        terms = lambda a, b: [a ** p * b ** q for p in range(4) for q in range(4 - p)]
        corners = [[sum(k * t for k, t in zip(row, terms(x / 10000, z / 10000))) for row in index["back"]] for x in (west, east) for z in (top, low)]
        self.box = min(c[0] for c in corners), min(c[1] for c in corners), max(c[0] for c in corners), max(c[1] for c in corners)
        today = datetime.datetime.now(ZoneInfo(index["zone"])).date() - datetime.timedelta(1)       # yesterday too: a bus after midnight belongs to it
        self.days = [today + datetime.timedelta(n) for n in range(DAYS + 1)]
        self.stops, self.lines, self.shapes, self.patterns, self.profiles, self.ends = [], {}, {}, {}, {}, []

    def add(self, address: str, wanted) -> None:
        mark = mark_of(self.city, address)
        file = zipfile.ZipFile(feed(address))
        names = set(file.namelist())
        read = lambda name, **more: pandas.read_csv(file.open(name), dtype=str, encoding="utf-8-sig", skipinitialspace=True, **more)
        assert "frequencies.txt" not in names or read("frequencies.txt").empty, "trips by frequency are not read yet"
        # on which days does a service go, as a number with one bit for each day
        runs, number = {}, {day.strftime("%Y%m%d"): n for n, day in enumerate(self.days)}
        if "calendar.txt" in names:
            for row in read("calendar.txt").to_dict("records"):
                for text, n in number.items():
                    if row["start_date"] <= text <= row["end_date"] and row[self.days[n].strftime("%A").lower()] == "1":
                        runs[row["service_id"]] = runs.get(row["service_id"], 0) | 1 << n
        if "calendar_dates.txt" in names:
            dates = read("calendar_dates.txt")
            for service, date, kind in dates.loc[dates["date"].isin(number), ["service_id", "date", "exception_type"]].itertuples(index=False):
                bit = 1 << number[date]
                runs[service] = runs.get(service, 0) | bit if kind == "1" else runs.get(service, 0) & ~bit
        runs = {service: bits for service, bits in runs.items() if bits}
        routes = read("routes.txt")
        routes = (routes[wanted(routes)] if wanted else routes).set_index("route_id")
        agencies = read("agency.txt")
        called = dict(zip(agencies["agency_id"], agencies["agency_name"])) if "agency_id" in agencies else {}
        trips = read("trips.txt")
        trips = trips[trips["route_id"].isin(routes.index) & trips["service_id"].isin(runs)]
        stops = read("stops.txt").dropna(subset=["stop_lat", "stop_lon"])
        lon, lat = stops["stop_lon"].astype(float), stops["stop_lat"].astype(float)
        west, south, east, north = self.box
        stops = stops[(lon > west) & (lon < east) & (lat > south) & (lat < north)].set_index("stop_id")
        columns = [c for c in ("trip_id", "stop_id", "stop_sequence", "arrival_time", "departure_time", "pickup_type", "drop_off_type")]
        calls = pandas.concat(part[part["stop_id"].isin(stops.index)] for part in read("stop_times.txt", usecols=lambda c: c in columns, chunksize=2_000_000))
        calls = calls[calls["trip_id"].isin(set(trips["trip_id"])) & calls["arrival_time"].notna() & calls["departure_time"].notna()]
        calls = calls.assign(n=calls["stop_sequence"].astype(int)).sort_values(["trip_id", "n"])
        trips = trips.set_index("trip_id")
        clean = lambda text: text.split(", ", 1)[-1] if self.city == "groningen" and text.startswith("Groningen, ") else text
        spot, used_shapes, made, days = {}, set(), 0, 0
        key = "realtime_trip_id" if "realtime_trip_id" in trips else None
        for name, group in calls.groupby("trip_id", sort=False):
            if len(group) < 2:
                continue
            trip = trips.loc[name]
            route, rows = routes.loc[trip["route_id"]], list(group.itertuples())
            for row in rows:
                if row.stop_id not in spot:
                    about = stops.loc[row.stop_id]
                    platform = about.get("platform_code")
                    spot[row.stop_id] = len(self.stops)
                    self.stops.append([clean(about["stop_name"]), round(float(about["stop_lon"]), 6), round(float(about["stop_lat"]), 6), platform if isinstance(platform, str) else None, mark + row.stop_id])
            short = next((v for v in (route.get("route_short_name"), route.get("route_long_name")) if isinstance(v, str) and v), "")
            by = called.get(route.get("agency_id")) or agencies["agency_name"].iloc[0]
            line = self.lines.setdefault((short, kind_of(route["route_type"]), by, dark(route.get("route_color"))), len(self.lines))
            head = trip.get("trip_headsign")
            shape = trip.get("shape_id")
            shape = (address, shape) if isinstance(shape, str) else None
            used_shapes.add(shape)
            no_on = tuple(k for k, row in enumerate(rows[:-1]) if getattr(row, "pickup_type", None) == "1")
            no_off = tuple(k for k, row in enumerate(rows) if k and getattr(row, "drop_off_type", None) == "1")
            pattern = self.patterns.setdefault((line, clean(head) if isinstance(head, str) else rows[-1] and self.stops[spot[rows[-1].stop_id]][0], tuple(spot[row.stop_id] for row in rows), shape, no_on, no_off), [])
            times, before = [], seconds(rows[0].departure_time)
            start = before
            for row in rows[1:]:
                a, b = seconds(row.arrival_time), seconds(row.departure_time)
                times += [a - before, b - a]
                before = b
            profile = self.profiles.setdefault(tuple(times), len(self.profiles))
            days |= runs[trip["service_id"]]
            pattern.append([runs[trip["service_id"]], start, profile, mark + (trip[key] if key else name)])
            made += 1
        if "shapes.txt" in names:
            some = {one[1] for one in used_shapes if one}
            points = pandas.concat(part[part["shape_id"].isin(some)] for part in read("shapes.txt", chunksize=2_000_000))
            points = points.assign(n=points["shape_pt_sequence"].astype(int), x=points["shape_pt_lon"].astype(float), y=points["shape_pt_lat"].astype(float)).sort_values(["shape_id", "n"])
            edge = .02
            for name, group in points.groupby("shape_id"):
                line = [(x, y) for x, y in zip(group["x"], group["y"])]
                inside = [k for k, (x, y) in enumerate(line) if west - edge < x < east + edge and south - edge < y < north + edge]
                if len(inside) > 1:
                    self.shapes[(address, name)] = thinner(line[max(0, inside[0] - 1):inside[-1] + 2], 4)
        if made:
            self.ends.append(days.bit_length())
        print(f"  {address.split('/')[2]}: {made} trips, {len(spot)} stops, until {self.days[days.bit_length() - 1] if made else 'never'}", flush=True)

    def save(self) -> None:
        # Where the first company stops, everything stops: otherwise its trips would be missing without anybody knowing.
        self.days = self.days[:min(self.ends)]
        ahead = [sum(1 for trips in self.patterns.values() for one in trips if one[0] >> day & 1) for day in range(1, 8)]
        assert max(ahead) > 20, f"hardly any trips in the coming week, so the old timetable stays: {ahead}"
        number, shapes = {}, []
        for key, line in self.shapes.items():
            number[key], flat, x0, y0 = len(shapes), [], 0, 0
            for x, y in line:
                x, y = round(x * 1e5), round(y * 1e5)
                flat += [x - x0, y - y0]
                x0, y0 = x, y
            shapes.append(flat)
        patterns, ids, masks = [], {}, {}
        for (line, head, stops, shape, no_on, no_off), trips in self.patterns.items():
            trips.sort(key=lambda one: one[1])
            for n, one in enumerate(trips):
                ids.setdefault(one[3], []).append([len(patterns), n])
            patterns.append({"l": line, "h": head, "s": list(stops), **({"g": number[shape]} if shape in number else {}), **({"no": list(no_on)} if no_on else {}), **({"nx": list(no_off)} if no_off else {}),
                             "t": [v for runs, start, profile, _ in trips for v in (masks.setdefault(runs, len(masks)), start, profile)]})
        out = {"made": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"), "days": [day.strftime("%Y%m%d") for day in self.days], "stops": [one[:4] for one in self.stops], "lines": [list(one) for one in self.lines], "runs": list(masks), "profiles": [list(one) for one in self.profiles], "shapes": shapes, "patterns": patterns}
        for name, content in (("transit", out), ("transit-ids", {"stops": {one[4]: n for n, one in enumerate(self.stops)}, "trips": ids})):
            path = self.folder / "pack" / f"{name}.json"
            path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(f"  {name}: {path.stat().st_size // 1000} kB", flush=True)
        import gzip
        print(f"  packed for the way: {len(gzip.compress((self.folder / 'pack' / 'transit.json').read_bytes(), 6)) // 1000} kB; {len(patterns)} patterns, {len(self.profiles)} profiles, {sum(map(len, self.patterns.values()))} trips")
        for day in range(min(9, len(self.days))):
            print("   ", self.days[day], sum(1 for trips in self.patterns.values() for one in trips if one[0] >> day & 1), "trips")


if __name__ == "__main__":
    words = [one for one in sys.argv[1:] if one != "--open"]
    made = Timetable(words[0], Path(words[1]).resolve() if len(words) > 1 else HERE / "cities" / words[0])
    for address, wanted in FEEDS[made.city]:
        if "--open" not in sys.argv or not address.startswith(CLOSED):
            made.add(address, wanted)
    made.save()

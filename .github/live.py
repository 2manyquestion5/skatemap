"""Fetches what changes during the day, for every city in packs/: rain, wind, roadworks and events.

Runs on GitHub (workflows/site.yml), so that a phone only ever talks to the site itself. Writes live/<city>.json.
What cannot be fetched now is taken from the version that is online, and is null when that is not there either.

Rain: KNMI, CC BY 4.0. Wind, and rain when KNMI is busy: Open-Meteo.com, CC BY 4.0, free for sites without advertising. Roadworks and events: NDW, CC0.
Try it: uv run --no-project --with h5py python .github/live.py
"""

import gzip
import io
import json
import math
import os
import re
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).parent.parent
# KNMI's public key for everybody, from developer.dataplatform.knmi.nl/open-data-api. Works until 1 August 2027.
# An own free key is more reliable: put it in the repository's secrets as KNMI_KEY.
EVERYBODY = "eyJvcmciOiI1ZTU1NGUxOTI3NGE5NjAwMDEyYTNlYjEiLCJpZCI6IjUzYTg1ZDBhMmQ5YzRkYzJiYWNlNzQ4NTQ2Zjk4ODExIiwiaCI6Im11cm11cjEyOCJ9"
RADAR = "https://api.dataplatform.knmi.nl/open-data/v1/datasets/radar_forecast/versions/2.0/files"
WORKS = "https://opendata.ndw.nu/planningsfeed_wegwerkzaamheden_en_evenementen.xml.gz"
AHEAD, WORKS_KEPT = timedelta(days=14), timedelta(hours=3)
NOW = datetime.now(timezone.utc)

# The list has free text, sometimes with the name of a person or a firm in it. None of that goes online: only what kind of work it is, in our own words.
KINDS = [(r"moving house|verhuiz", "Moving house"), (r"festival", "Festival"), (r"sport|voetbal", "Sports event"), (r"cables|kabel|leiding|glasvezel", "Cables and pipes"),
         (r"sewers|riool|riolering", "Work on the sewers"), (r"building work|bouw|takel|sloop|woonwijk", "Building work"), (r"tree work|kappen|snoei|boom|bomen", "Tree work"),
         (r"roadside|berm|groen", "Work on the roadside")]
SAYS = {"Weg dicht in beide richtingen": "Road closed both ways", "Weg dicht in één richting": "Road closed one way", "Weg dicht in een richting": "Road closed one way",
        "Verminderd aantal rijstroken beschikbaar": "Less room on the road", "Parkeerverbod": "No parking", "Snelheidsbeperking": "Lower speed limit",
        "Beperking voor langzaam verkeer": "Less room for bikes and walkers",
        "Geen gevolgen voor verkeer": "Traffic is not affected"}
OWNERS = r"(Gemeente|Provincie|Waterschap|Hoogheemraadschap|Rijkswaterstaat|ProRail)\b[\w' -]{0,40}"


def get(address: str, **headers) -> bytes:
    for wait in (10, 30):            # the public key of KNMI is shared by everybody, and sometimes busy
        try:
            return ask(address, headers)
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(wait)
    return ask(address, headers)


def ask(address: str, headers: dict) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "skatemap-live", **headers}), timeout=90) as answer:
        return answer.read()


def stamp(when: datetime) -> str:
    return when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def read_time(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


# ---------------------------------------------------------------- rain

def radar():
    import h5py
    key = {"Authorization": os.environ.get("KNMI_KEY") or EVERYBODY}
    newest = json.loads(get(RADAR + "?maxKeys=1&orderBy=created&sorting=desc", **key))["files"][0]["filename"]
    return h5py.File(io.BytesIO(get(json.loads(get(f"{RADAR}/{newest}/url", **key))["temporaryDownloadUrl"])))


def pixel(lon: float, lat: float) -> tuple[int, int]:
    """Row and column in the radar picture: polar stereographic, true at 60 degrees north, pixels of 1 km."""
    a, b = 6378.137, 6356.752
    e = math.sqrt(1 - (b / a) ** 2)
    t = lambda phi: math.tan(math.pi / 4 - phi / 2) / ((1 - e * math.sin(phi)) / (1 + e * math.sin(phi))) ** (e / 2)
    true = math.radians(60)
    m = math.cos(true) / math.sqrt(1 - (e * math.sin(true)) ** 2)
    rho = a * m * t(math.radians(lat)) / t(true)
    x, y = rho * math.sin(math.radians(lon)), -rho * math.cos(math.radians(lon))
    return math.floor(-y - 3650), math.floor(x)


def rain(file, box: list[float]) -> dict | None:
    """Hundredths of a millimetre per 5 minutes, for a grid of about 1 km over the city, rows from south to north."""
    west, south, east, north = box
    cols, rows = math.ceil((east - west) * 111.32 * math.cos(math.radians(south))), math.ceil((north - south) * 111.32)
    start = datetime.strptime(file["image1"].attrs["image_datetime_valid"].decode(), "%d-%b-%Y;%H:%M:%S.%f").replace(tzinfo=timezone.utc)
    cells = [pixel(west + (c + 0.5) * (east - west) / cols, south + (r + 0.5) * (north - south) / rows) for r in range(rows) for c in range(cols)]
    count = int(file["overview"].attrs["number_image_groups"][0])
    steps = []
    for n in range(1, count + 1):
        picture = file[f"image{n}/image_data"][()]
        if not all(0 <= r < picture.shape[0] and 0 <= c < picture.shape[1] for r, c in cells):
            return None
        values = [int(picture[r, c]) for r, c in cells]
        if any(value >= 65534 for value in values):      # the radar does not see this place
            return None
        steps.append(values if any(values) else 0)
    return {"start": stamp(start), "step": 5, "box": box, "cols": cols, "rows": rows, "by": "KNMI", "sums": steps}


def rougher(pack: dict) -> dict:
    """When KNMI does not answer: one forecast for the whole city, per 15 minutes."""
    lon, lat = pack["middle"]
    said = json.loads(get(f"https://api.open-meteo.com/v1/forecast?latitude={lat:.2f}&longitude={lon:.2f}"
                          "&minutely_15=precipitation&forecast_minutely_15=13&timezone=UTC"))["minutely_15"]
    return {"start": said["time"][0] + ":00Z", "step": 15, "box": pack["box"], "cols": 1, "rows": 1, "by": "Open-Meteo",
            "sums": [[round((value or 0) * 100)] for value in said["precipitation"]]}


def recent(found: dict | None) -> dict | None:
    return found if found and found["by"] == "KNMI" and NOW - read_time(found["start"]) < timedelta(minutes=40) else None


# ---------------------------------------------------------------- wind

def wind(middle: list[float]) -> dict:
    said = json.loads(get(f"https://api.open-meteo.com/v1/forecast?latitude={middle[1]:.2f}&longitude={middle[0]:.2f}"
                          "&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m&forecast_hours=6&timezone=UTC"))["hourly"]
    return {"start": said["time"][0] + ":00Z", "speed": said["wind_speed_10m"], "gust": said["wind_gusts_10m"], "from": said["wind_direction_10m"]}


# ---------------------------------------------------------------- roadworks and events

def tag(element) -> str:
    return element.tag.split("}")[-1]


def inside(element, name: str):
    return [one for one in element.iter() if tag(one) == name]


def said(element) -> list[str]:
    return [one.text.strip() for one in inside(element, "value") if one.text and one.text.strip()]


def kind_of(text: str, first: str) -> str:
    """What it is, out of the free text, in our own words. Reads its own words too, so it can go over an older list again."""
    return next((words for test, words in KINDS if re.search(test, text, re.IGNORECASE)), "Event" if first == "event" else "Roadworks")


def meaning(text: str) -> str:
    """What it means for you, or nothing when it is said in a way that we do not know."""
    if known := next((new for old, new in SAYS.items() if text.startswith((old, new))), ""):
        return known
    return "No parking" if re.search(r"parkeer", text, re.IGNORECASE) else "Less room for bikes and walkers" if re.search(r"fiets|voetpad", text, re.IGNORECASE) else ""


def clean(one: dict) -> dict:
    """Without the free text. Also for the list that is online already, which is used again for some hours."""
    return one | {"what": kind_of(one["what"], one["k"]), "says": [text for text in dict.fromkeys(meaning(text) for text in one["says"]) if text],
                  "by": one["by"] if re.fullmatch(OWNERS, one["by"]) else ""}


def notice(situation) -> dict | None:
    """One set of roadworks or one event, or None when it is over or far away in time."""
    main = first = None
    kinds = {"MaintenanceWorks": "works", "ConstructionWorks": "works", "PublicEvent": "event"}
    closed = []
    for record in inside(situation, "situationRecord"):
        kind = next((value.split(":")[-1] for key, value in record.attrib.items() if key.endswith("type")), "")
        if kind in kinds and main is None:
            main, first = record, kinds[kind]
        if any(one.text in ("carriagewayClosures", "roadClosed") for one in inside(record, "roadOrCarriagewayOrLaneManagementType")):
            for places in inside(record, "posList"):
                flat = [float(part) for part in (places.text or "").split()]
                line = [[round(lon, 6), round(lat, 6)] for lat, lon in zip(flat[::2], flat[1::2])]
                if len(line) > 1 and line not in closed and line[::-1] not in closed:
                    closed.append(line)
    if main is None:
        return None
    lat, lon = inside(main, "latitude"), inside(main, "longitude")
    start, end = inside(main, "overallStartTime"), inside(main, "overallEndTime")
    if not (lat and lon and start) or read_time(start[0].text) > NOW + AHEAD or (end and read_time(end[0].text) < NOW):
        return None
    cause = [text for part in inside(main, "causeDescription") for text in said(part)]
    warns = [text for part in inside(main, "generalPublicComment") if any(kind.text == "warning" for kind in inside(part, "commentType")) for text in said(part)]
    periods = [[one[0][0].text, one[1][0].text] for one in ((inside(part, "startOfPeriod"), inside(part, "endOfPeriod")) for part in inside(main, "validPeriod")) if one[0] and one[1]]
    periods = [one for one in periods if read_time(one[1]) > NOW and read_time(one[0]) < NOW + AHEAD][:20]
    found = {"id": situation.attrib["id"], "k": first, "at": [round(float(lon[0].text), 6), round(float(lat[0].text), 6)],
             "from": start[0].text, "to": end[0].text if end else None, "periods": periods,
             "what": cause[0] if cause else "", "says": warns[:3],
             "by": next(iter(said(inside(main, "source")[0])), "") if inside(main, "source") else ""}
    return clean(found) | ({"closed": closed} if closed else {})


def notices(boxes: dict[str, list[float]]) -> dict[str, list[dict]]:
    found = {city: [] for city in boxes}
    for _, element in ET.iterparse(gzip.GzipFile(fileobj=io.BytesIO(get(WORKS)))):
        if tag(element) != "situation":
            continue
        if one := notice(element):
            for city, (west, south, east, north) in boxes.items():
                if west < one["at"][0] < east and south < one["at"][1] < north:
                    found[city].append(one)
        element.clear()
    return found


# ---------------------------------------------------------------- together

def attempt(what: str, action, *given):
    try:
        return action(*given)
    except Exception as error:       # one source that is down must not stop the others, or the site itself
        print(f"{what}: {type(error).__name__}: {error}")
        return None


def online(city: str) -> dict:
    name = ROOT / "CNAME"
    return (attempt("the version online", lambda: json.loads(get(f"https://{name.read_text().strip()}/live/{city}.json"))) if name.exists() else None) or {}


def main() -> None:
    packs = {path.parent.name: json.loads(path.read_text(encoding="utf-8")) for path in sorted((ROOT / "packs").glob("*/pack.json"))}
    old = {city: online(city) for city in packs}
    for one in old.values():
        if one.get("works"):
            one["works"]["list"] = [clean(each) for each in one["works"]["list"]]
    # The list of works is large and changes slowly, so it is not fetched every time.
    fresh = lambda one: one.get("works") and NOW - read_time(one["works"]["made"]) < WORKS_KEPT
    works = None if all(fresh(one) for one in old.values()) else attempt("works", notices, {city: pack["box"] for city, pack in packs.items()})
    file = attempt("rain", radar)
    (ROOT / "live").mkdir(exist_ok=True)
    for city, pack in packs.items():
        content = {"format": 1, "made": stamp(NOW),
                   "rain": (attempt("rain", rain, file, pack["box"]) if file else None) or recent(old[city].get("rain")) or attempt("rain", rougher, pack),
                   "wind": attempt("wind", wind, pack["middle"]) or old[city].get("wind"),
                   "works": {"made": stamp(NOW), "list": works[city]} if works else old[city].get("works")}
        text = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
        (ROOT / "live" / f"{city}.json").write_text(text, encoding="utf-8")
        print(f"{city}: {len(text) / 1000:.0f} kB, rain {content['rain']['by'] if content['rain'] else 'no'}, wind {'yes' if content['wind'] else 'no'}, "
              f"{len((content['works'] or {}).get('list', []))} works and events")


if __name__ == "__main__":
    main()

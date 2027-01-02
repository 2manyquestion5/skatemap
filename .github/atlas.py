"""Fetches the weather for the city atlas in city/, so that a visitor's browser only talks to the site itself. Writes live/weather-<city>.json,
and for the two cities at the sea live/sea-<city>.json: waves (Open-Meteo), tides and one buoy (NOAA). The same as sea() in server.py.

Open-Meteo.com, CC BY 4.0, free for sites without advertising. Only the middle of the five cities is asked for."""

import json
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

LIVE = Path(__file__).parent.parent / "live"
PLACES = {"groningen": "latitude=53.22&longitude=6.57&timezone=Europe%2FAmsterdam", "santa-barbara": "latitude=34.42&longitude=-119.70&timezone=America%2FLos_Angeles", "pasadena": "latitude=34.15&longitude=-118.14&timezone=America%2FLos_Angeles", "downtown-la": "latitude=34.05&longitude=-118.25&timezone=America%2FLos_Angeles", "long-beach": "latitude=33.77&longitude=-118.19&timezone=America%2FLos_Angeles"}
WHAT = "temperature_2m,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m"

LIVE.mkdir(exist_ok=True)
for city, place in PLACES.items():
    address = f"https://api.open-meteo.com/v1/forecast?{place}&current={WHAT},is_day&hourly={WHAT}&past_days=2&forecast_days=2"
    try:
        with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "open-data-client"}), timeout=30) as answer:
            found = json.load(answer)
        (LIVE / f"weather-{city}.json").write_text(json.dumps(found, separators=(",", ":")), encoding="utf-8")
        print(city, found["current"]["temperature_2m"], "degrees")
    except Exception as error:            # without weather the atlas still works
        print(city, "no weather:", error)

# The sea at the beaches: waves out of a model (Open-Meteo, CC BY 4.0, non-commercial), the tides of NOAA, and one buoy that measures near Long Beach.
SEAS = {"santa-barbara": ("latitude=34.40&longitude=-119.69", "9411340", None), "long-beach": ("latitude=33.75&longitude=-118.15", "9410680", "46256")}
WAVES = "wave_height,wave_period,wave_direction,sea_surface_temperature"


def ask(address):
    with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "open-data-client"}), timeout=30) as answer:
        return answer.read()


def buoy(text):
    for line in text.splitlines()[2:12]:
        part = line.split()
        if part[8] != "MM" and part[9] != "MM":
            number = lambda one: None if one == "MM" else float(one)
            return {"high": float(part[8]), "seconds": float(part[9]), "from": number(part[11]), "water": number(part[14]), "at": int(datetime(*map(int, part[:5]), tzinfo=timezone.utc).timestamp())}
    return None


# With date=today NOAA leaves out the range and stops at midnight. So four days from yesterday, by the winter time of California.
yesterday = (datetime.now(timezone(timedelta(hours=-8))) - timedelta(days=1)).strftime("%Y%m%d")
for city, (where, station, near) in SEAS.items():
    found = {"waves": None, "tides": None, "buoy": None}
    for key, address, read in (("waves", f"https://marine-api.open-meteo.com/v1/marine?{where}&hourly={WAVES}&forecast_days=2&timezone=America%2FLos_Angeles", lambda body: json.loads(body)["hourly"]),
                               ("tides", f"https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?begin_date={yesterday}&range=96&station={station}&product=predictions&datum=MLLW&time_zone=lst_ldt&interval=hilo&units=metric&format=json", lambda body: json.loads(body)["predictions"]),
                               ("buoy", near and f"https://www.ndbc.noaa.gov/data/realtime2/{near}.txt", lambda body: buoy(body.decode()))):
        try:
            found[key] = read(ask(address)) if address else None
        except Exception as error:        # without the sea the atlas still works
            print(city, "no", key + ":", error)
    (LIVE / f"sea-{city}.json").write_text(json.dumps(found, separators=(",", ":")), encoding="utf-8")

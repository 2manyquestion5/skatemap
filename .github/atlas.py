"""Fetches the weather for the city atlas in city/, so that a visitor's browser only talks to the site itself. Writes live/weather-<city>.json.

Open-Meteo.com, CC BY 4.0, free for sites without advertising. Only the middle of the three cities is asked for."""

import json
import urllib.request
from pathlib import Path

LIVE = Path(__file__).parent.parent / "live"
PLACES = {"groningen": "latitude=53.22&longitude=6.57&timezone=Europe%2FAmsterdam", "santa-barbara": "latitude=34.42&longitude=-119.70&timezone=America%2FLos_Angeles", "long-beach": "latitude=33.77&longitude=-118.19&timezone=America%2FLos_Angeles"}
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
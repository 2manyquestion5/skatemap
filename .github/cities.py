"""The cities of the atlas. To add one: an area file in the harvester, and a row here.

box: west, south, east, north in degrees, the part that is drawn. crs: a map in metres that fits there."""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
HARVESTER = HERE.parents[2] / "harvester"
sys.path.insert(0, str(HARVESTER))

SIDE = 500        # metres, one square of the city

CITIES = {
    "groningen": {"name": "Groningen", "crs": "EPSG:28992", "box": None, "middle": (6.5668, 53.2190), "zone": "Europe/Amsterdam", "heights": "ahn", "country": "nl",
                  "photo": "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?service=WMS&version=1.3.0&request=GetMap&layers=Actueel_orthoHR&styles=&crs=EPSG:28992&bbox={w},{s},{e},{n}&width={px}&height={px}&format=image/jpeg"},
    "santa-barbara": {"name": "Santa Barbara", "crs": "EPSG:26911", "box": (-119.765, 34.386, -119.625, 34.462), "middle": (-119.6982, 34.4208), "zone": "America/Los_Angeles", "heights": "usgs", "country": "us",
                      "scan": "laser scan of 2018", "trees": "City of Santa Barbara and West Coast Arborists",
                      "photo": "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox={w},{s},{e},{n}&bboxSR=26911&imageSR=26911&size={px},{px}&format=jpg&f=image"},
    # outline: only inside the city itself, with Signal Hill, which lies in the middle of it. South of the box is open sea.
    "long-beach": {"name": "Long Beach", "crs": "EPSG:26911", "box": (-118.2495, 33.722, -118.0625, 33.887), "outline": True, "middle": (-118.1915, 33.7690), "zone": "America/Los_Angeles", "heights": "usgs", "country": "us",
                   "ept": "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/CA_LosAngeles_1_B23/", "scan": "laser scan of 2023", "trees": "list of the City of Long Beach, copied by Matt Stiles, 2024",
                   "photo": "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox={w},{s},{e},{n}&bboxSR=26911&imageSR=26911&size={px},{px}&format=jpg&f=image"},
}


def outline_of(city: str, area):
    """The part of the box that is drawn, in the metres of the city: all of it, or only what lies inside the borders, without holes."""
    import geopandas
    import shapely
    about = CITIES[city]
    box = geopandas.GeoSeries([shapely.box(*about["box"])], crs="EPSG:4326").to_crs(about["crs"]).iloc[0]
    if not about.get("outline"):
        return box
    shape = area.core.to_crs(about["crs"]).iloc[0]
    whole = shapely.union_all([shapely.Polygon(one.exterior) for one in shapely.get_parts(shape)])
    return whole.buffer(150).intersection(box)

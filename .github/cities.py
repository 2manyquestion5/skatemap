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
    # Made on 2027-01-01. Their area is described here (OURS below) and not in the harvester, which has its own chat.
    "pasadena": {"name": "Pasadena", "crs": "EPSG:26911", "box": (-118.2005, 34.1155, -118.0635, 34.2535), "outline": True, "middle": (-118.1503, 34.1458), "zone": "America/Los_Angeles", "heights": "usgs", "country": "us",
                 "ept": "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/CA_LosAngeles_1_B23/", "scan": "laser scan of 2023", "trees": "street trees of the City of Pasadena, 2023, and trees of OpenStreetMap", "more_trees": True,
                 "photo": "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox={w},{s},{e},{n}&bboxSR=26911&imageSR=26911&size={px},{px}&format=jpg&f=image"},
    "downtown-la": {"name": "Downtown LA", "crs": "EPSG:26911", "box": (-118.2765, 34.0130, -118.2205, 34.0740), "outline": True, "middle": (-118.2517, 34.0487), "zone": "America/Los_Angeles", "heights": "usgs", "country": "us",
                    "ept": "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/CA_LosAngeles_1_B23/", "scan": "laser scan of 2023", "trees": "street trees of the City of Los Angeles, copied by Matt Stiles, 2026, and trees of OpenStreetMap", "more_trees": True, "towers": True, "around": 2000,
                    "photo": "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox={w},{s},{e},{n}&bboxSR=26911&imageSR=26911&size={px},{px}&format=jpg&f=image"},
}

# Areas that the harvester does not know. Their downloads stay in this project, in cities/_sources/<city>.
OURS = {
    "pasadena": {"name": "Pasadena", "region": "north-america/us/california/socal", "outline_of": {"name": "Pasadena", "admin_level": "8"}, "buffer": 1000},
    # No border on OpenStreetMap: Downtown and Chinatown (and 2 km around them, for the skateparks of Echo Park and Lake Street) from the neighbourhoods of the Los Angeles Times, shared by the city (CC BY 4.0).
    "downtown-la": {"name": "Downtown LA", "region": "north-america/us/california/socal", "outline_of": {"file": "outline.geojson"}, "buffer": 2200},
}


def _ours():
    """Lets read_area of the harvester find the areas above as well, without a change in that project."""
    try:
        import geopandas
        import harvester.area as there
    except ImportError:          # timetable.py and moving.py run without the harvester, and do not ask for an area
        return
    known = there.read_area

    class Ours(there.Area):
        @property
        def folder(self):
            return HERE / "cities" / "_sources" / self.id

        @property
        def core(self):
            if "file" not in self.outline_of:
                return there.Area.core.func(self)
            return geopandas.GeoSeries([geopandas.read_file(self.download(self.outline_of["file"])).union_all()], crs=there.DEGREES)

    there.read_area = lambda city: Ours(id=city, extra=(), **OURS[city]) if city in OURS else known(city)


_ours()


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
    return whole.buffer(about.get("around", 150)).intersection(box)

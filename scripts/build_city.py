"""Build one city's map file (PMTiles) from Overture Maps open data.

    pip install pyarrow shapely
    python scripts/build_city.py pune 73.70,18.35,74.00,18.65

Needs `tippecanoe` (https://github.com/felt/tippecanoe) on the PATH, or its
location in the TIPPECANOE variable.

Overture publishes the whole world as Parquet files in a public bucket. Parquet
keeps the smallest and largest value of each column per block, so a filter on
the bounding box downloads only the blocks that touch the city.
"""

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely

RELEASE = "2026-12-16.0"
BUCKET = "overturemaps-us-west-2"

# The first zoom level each road appears at. Small streets would only be noise,
# and extra bytes, when the whole city is on screen.
ROAD_ZOOM = {
    "motorway": 8, "trunk": 8, "primary": 9, "secondary": 10, "tertiary": 11,
    "residential": 12, "unclassified": 12, "living_street": 12,
}
GREEN = {"park", "garden", "grass", "recreation_ground", "golf_course", "nature_reserve"}


def read(theme, kind, columns, box):
    west, south, east, north = box
    # The part of a file that a request reads is chosen by this filter.
    touches = (
        (pc.field("bbox", "xmax") > west) & (pc.field("bbox", "xmin") < east)
        & (pc.field("bbox", "ymax") > south) & (pc.field("bbox", "ymin") < north)
    )
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
    data = ds.dataset(f"{BUCKET}/release/{RELEASE}/theme={theme}/type={kind}/", filesystem=s3)
    return data.to_table(columns=[*columns, "geometry"], filter=touches).to_pylist()


def feature(row, properties, min_zoom, area):
    shape = shapely.from_wkb(row["geometry"]).intersection(area)
    if shape.is_empty:
        return None
    return {
        "type": "Feature",
        "properties": {k: v for k, v in properties.items() if v is not None},
        "geometry": shapely.geometry.mapping(shape),
        "tippecanoe": {"minzoom": min_zoom},
    }


def name(row):
    return (row["names"] or {}).get("primary")


def layers(box):
    area = shapely.box(*box)
    roads, water, green = [], [], []

    for row in read("transportation", "segment", ["names", "subtype", "class"], box):
        if row["subtype"] == "road":
            kind = row["class"]
        elif row["subtype"] == "rail" and row["class"] == "standard_gauge":
            kind = "rail"
        else:
            continue
        roads.append(feature(row, {"kind": kind, "name": name(row)}, ROAD_ZOOM.get(kind, 13), area))

    for row in read("base", "water", ["names", "subtype", "class"], box):
        if row["class"] != "swimming_pool":
            big = row["subtype"] in {"river", "lake", "reservoir"}
            water.append(feature(row, {"name": name(row)}, 8 if big else 12, area))

    for row in read("base", "land_use", ["names", "class"], box):
        if row["class"] in GREEN:
            green.append(feature(row, {"name": name(row)}, 10, area))

    return {"roads": roads, "water": water, "green": green}


def main():
    city, box = sys.argv[1], [float(n) for n in sys.argv[2].split(",")]
    out = Path("public/cities") / f"{city}.pmtiles"
    out.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as folder:
        inputs = []
        for layer, features in layers(box).items():
            path = Path(folder) / f"{layer}.geojsonl"
            path.write_text("\n".join(json.dumps(f) for f in features if f))
            inputs += ["-L", f"{layer}:{path}"]
            print(f"{layer}: {len(features)} shapes")
        subprocess.run(
            [os.environ.get("TIPPECANOE", "tippecanoe"), "-o", str(out), "--force", "--quiet",
             "-Z8", "-z14", "--drop-densest-as-needed", "--coalesce",
             "--attribution", "© OpenStreetMap contributors, Overture Maps Foundation", *inputs],
            check=True,
        )
    print(f"{out}: {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

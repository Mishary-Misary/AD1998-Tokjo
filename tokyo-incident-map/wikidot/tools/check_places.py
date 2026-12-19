"""PLACES の座標が陸（海岸から3km以内）にあるかを確かめる。使い方: python3 -I wikidot/tools/check_places.py japan.geojson"""
import json, sys
from pathlib import Path
from shapely.geometry import shape, Point
from shapely.ops import unary_union
sys.path.insert(0, str(Path(__file__).resolve().parent))
from places import PLACES, PLACES_FAR

land = unary_union([shape(f["geometry"]) for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"]])
bad = 0
names = set()
for n, lo, la, t in PLACES + PLACES_FAR:
    p = Point(lo, la)
    if n in names:
        print("重複", n)
    names.add(n)
    d = 0 if land.contains(p) else land.distance(p)
    if d > 0.03:
        bad += 1
        print("陸から遠い", n, lo, la, round(d, 3))
print(len(PLACES), "+", len(PLACES_FAR), "地名", bad, "件が要確認")

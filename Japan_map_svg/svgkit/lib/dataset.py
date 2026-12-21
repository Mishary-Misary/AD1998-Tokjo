"""中間形式（手法Aも手法Bも、これを書き出す。build.py はこれだけを読む）。

data/<手法>/ に、経度緯度（EPSG:4326）の GeoJSON を置く。どれも FeatureCollection（圧縮せず1行）。

  land.geojson         陸（Polygon / MultiPolygon）。タイル由来のときは切れ切れでもよい（build が合わせる）
  coast.geojson        海岸線（LineString）。無ければ、land の輪郭から作る
  pref_border.geojson  都道府県界（LineString。県どうしの境だけ。海岸線は含めない）
  muni_border.geojson  市区町村界（同上）
  rail.geojson         鉄道。properties.cls = 1（主要）/ 2（その他）
  road.geojson         道路。properties.cls = 1（高速）/ 2（国道・主要道路）/ 3（都道府県道）/ 4（市区町村道など）

ファイルが無い層は、その層を作らない。
"""
from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import mapping, shape

NAMES = ["land", "coast", "pref_border", "muni_border", "rail", "road"]


def save_features(path, items):
    """items: [(shapely geometry, properties dict), …]"""
    feats = [{"type": "Feature", "properties": props or {}, "geometry": mapping(g)} for g, props in items if g is not None and not g.is_empty]
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":"), ensure_ascii=False),
                          encoding="utf-8")
    return len(feats)


def _load(path):
    p = Path(path)
    if not p.exists():
        return None
    out = []
    for f in json.loads(p.read_text(encoding="utf-8"))["features"]:
        if f.get("geometry"):
            out.append((shape(f["geometry"]), f.get("properties") or {}))
    return out


class Dataset:
    def __init__(self, directory):
        d = Path(directory)
        self.directory = d
        self.land = _load(d / "land.geojson")
        self.coast = _load(d / "coast.geojson")
        self.pref_border = _load(d / "pref_border.geojson")
        self.muni_border = _load(d / "muni_border.geojson")
        rail, road = _load(d / "rail.geojson"), _load(d / "road.geojson")
        self.rail = self._by_class(rail)
        self.road = self._by_class(road)

    @staticmethod
    def _by_class(items):
        if items is None:
            return None
        out = {}
        for g, props in items:
            out.setdefault(int(props.get("cls", 1)), []).append(g)
        return out

    def available(self):
        return [n for n in NAMES if getattr(self, n) is not None]

#!/usr/bin/env python3
"""検証用の偽 PMTiles を作る（国土地理院のタイルと同じ層名・属性名。中身は手法Aの中間形式から）。

手法B（b.py）の「PMTiles の読み → MVT の復号 → 経度緯度に戻す → 帯でまとめる」が、ネットに出ずに確かめられる。
  python3 tests/make_fixture.py <手法Aの中間形式のフォルダ> <出力.pmtiles> [gsi|simple]

  gsi    （既定）実タイルで分かった中身に似せる：ズーム10・12のタイルには、陸の面 AdmArea も海岸線 Cstline も入れず、
         水域 WA（海）を入れる。市区町村界は、ズーム10には入れず、ズーム12にだけ入れる。
  simple 全部の層を全部のズームに入れる（最初に作った模型）

注意：本物のタイルの属性値（vt_rdctg など）は、b.py probe で確かめること。これは、同じ名前で作っただけの模型。
"""
from __future__ import annotations

import gzip
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import mapbox_vector_tile  # noqa: E402
import numpy as np  # noqa: E402
import shapely  # noqa: E402
from pmtiles.tile import Compression, TileType, zxy_to_tileid  # noqa: E402
from pmtiles.writer import write  # noqa: E402
from shapely.geometry import box  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

from b import lat_to_ty, lon_to_tx, tile_bounds  # noqa: E402
from lib.dataset import Dataset  # noqa: E402

BBOX = (139.2, 35.2, 140.4, 36.1)           # 模型を作る範囲（西,南,東,北）
ZOOMS = [10, 12]
EXT = 4096
ROAD_NAME = {1: "高速自動車国道等", 2: "国道", 3: "都道府県道"}


def to_px(g, z, x, y):
    n = 1 << z

    def tr(a):
        fx = (a[:, 0] + 180.0) / 360.0 * n - x
        fy = (1.0 - np.arcsinh(np.tan(np.radians(a[:, 1]))) / math.pi) / 2.0 * n - y
        return np.column_stack([fx * EXT, fy * EXT])
    return shapely.transform(g, tr)


def main(src, dest, mode="gsi"):
    ds = Dataset(src)
    clipbox = box(*BBOX)
    layers = {"AdmArea": [], "Cstline": [], "AdmBdry": [], "RdCL": [], "RailCL": []}
    for g, _ in ds.land:
        c = g.intersection(clipbox)
        layers["AdmArea"].append((c, {}))
        layers["Cstline"].append((c.boundary.intersection(box(BBOX[0] + 1e-3, BBOX[1] + 1e-3, BBOX[2] - 1e-3, BBOX[3] - 1e-3)), {}))
    for g, _ in ds.pref_border:
        layers["AdmBdry"].append((g.intersection(clipbox), {"vt_code": 1211}))
    for g, _ in ds.muni_border:
        layers["AdmBdry"].append((g.intersection(clipbox), {"vt_code": 1212}))
    for cls, gs in ds.road.items():
        if cls in ROAD_NAME:
            for g in gs:
                layers["RdCL"].append((g.intersection(clipbox), {"vt_rdctg": ROAD_NAME[cls]}))
    for cls, gs in ds.rail.items():
        for g in gs:
            layers["RailCL"].append((g.intersection(clipbox), {"vt_rtcode": "JR" if cls == 1 else "私鉄", "vt_railstate": "通常部"}))

    tiles = []
    for z in ZOOMS:
        n = 1 << z
        for x in range(lon_to_tx(BBOX[0], z), lon_to_tx(BBOX[2], z) + 1):
            for y in range(lat_to_ty(BBOX[3], z), lat_to_ty(BBOX[1], z) + 1):
                tb = box(*tile_bounds(z, x, y))
                buf = box(*tb.buffer(0.03 * (tb.bounds[2] - tb.bounds[0])).bounds)       # タイルの縁のはみ出し（buffer）
                out = []
                lay = dict(layers)
                if mode == "gsi":
                    # 実タイルに似せる：陸の面・海岸線は入れず、海を水域 WA で入れる。市区町村界はズーム12だけ
                    lay.pop("AdmArea"), lay.pop("Cstline")
                    land_u = unary_union([c for c, _ in layers["AdmArea"]])
                    lay["WA"] = [(buf.difference(land_u), {})]
                    if z < 12:
                        lay["AdmBdry"] = [(g, p) for g, p in layers["AdmBdry"] if p["vt_code"] != 1212]
                for name, items in lay.items():
                    feats = []
                    for g, p in items:
                        c = g.intersection(buf)
                        if c.is_empty:
                            continue
                        feats.append({"geometry": to_px(c, z, x, y), "properties": p})
                    if feats:
                        out.append({"name": name, "features": feats})
                if not out:
                    continue
                data = mapbox_vector_tile.encode(out, default_options={"y_coord_down": True, "extents": EXT})
                tiles.append((zxy_to_tileid(z, x, y), gzip.compress(data)))
    tiles.sort()
    with write(dest) as w:
        for tid, data in tiles:
            w.write_tile(tid, data)
        w.finalize({
            "tile_type": TileType.MVT, "tile_compression": Compression.GZIP,
            "min_zoom": min(ZOOMS), "max_zoom": max(ZOOMS),
            "min_lon_e7": int(BBOX[0] * 1e7), "min_lat_e7": int(BBOX[1] * 1e7),
            "max_lon_e7": int(BBOX[2] * 1e7), "max_lat_e7": int(BBOX[3] * 1e7),
            "center_zoom": 10, "center_lon_e7": int(139.767e7), "center_lat_e7": int(35.681e7),
        }, {"name": "fixture", "vector_layers": [{"id": k} for k in list(layers) + ["WA"]]})
    print(f"{dest}: {len(tiles)}枚、{Path(dest).stat().st_size / 1024:.0f}KB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "gsi")

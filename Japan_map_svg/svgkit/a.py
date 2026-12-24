#!/usr/bin/env python3
"""手法A：公開データ（地球地図日本・Natural Earth・国土数値情報の加工版）から中間形式を作る。

  python3 a.py fetch      # 元データをダウンロード（data/raw/a/。約110MB。GitHubの raw のみ）
  python3 a.py prepare    # 中間形式（data/a/）に変換
  python3 a.py all        # 両方

使うもの（いずれも GitHub の raw.githubusercontent.com から取れる）
  海岸線・都県界  dataofjapan/land の japan.geojson（地球地図日本。国土地理院）
  鉄道・道路      nvkelso/natural-earth-vector の ne_10m_railroads / ne_10m_roads（パブリックドメイン）
  市区町村界      smartnews-smri/japan-topography の N03-21_<県コード>_210101.json（国土数値情報の2021年1月版、簡略化1％）

限界：細かさは元データで決まる。海岸線・県境は東京付近で頂点間隔の中央値が約400m、市区町村界は約300m、
鉄道・道路は Natural Earth（縮尺1:1000万）で、環七・環八などの幹線街路や、細かい鉄道は入っていない。
そこまで要るときは手法B（b.py）。
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import shapely  # noqa: E402
from shapely.geometry import shape  # noqa: E402
from shapely.ops import linemerge, unary_union  # noqa: E402

from lib.dataset import save_features  # noqa: E402

RAW = HERE / "data" / "raw" / "a"
OUT = HERE / "data" / "a"

FRAME = (122.0, 24.0, 154.5, 46.0)          # 取り出す範囲（西,南,東,北）。日本の窓と同じ
MUNI_PREFS = [8, 9, 10, 11, 12, 13, 14]      # 市区町村界を取る県コード（1都6県）。増やすなら ["15","19","20","22"] など

GH = "https://raw.githubusercontent.com"
URLS = {
    "japan.geojson": f"{GH}/dataofjapan/land/master/japan.geojson",
    "ne_10m_railroads.geojson": f"{GH}/nvkelso/natural-earth-vector/master/geojson/ne_10m_railroads.geojson",
    "ne_10m_roads.geojson": f"{GH}/nvkelso/natural-earth-vector/master/geojson/ne_10m_roads.geojson",
}
for _p in MUNI_PREFS:
    URLS[f"N03-21_{_p:02d}_210101.json"] = f"{GH}/smartnews-smri/japan-topography/main/data/municipality/geojson/s0010/N03-21_{_p:02d}_210101.json"

# 等級の決め方（Natural Earth の scalerank など）
RAIL_CLS1_MAX, RAIL_CLS2_MAX = 5, 7          # scalerank <= 5 → 主要(1)、<= 7 → その他(2)。それより下は載せない
ROAD_CLS3_MAX = 7                            # type が Unknown の道路は、scalerank <= 7 だけ 3 にする


def fetch(force=False):
    RAW.mkdir(parents=True, exist_ok=True)
    for name, url in URLS.items():
        dest = RAW / name
        if dest.exists() and not force:
            print(f"  済み {name}")
            continue
        print(f"  取得 {name} …", flush=True)
        req = urllib.request.Request(url, headers={"User-Agent": "AD1998-Tokjo-svgkit"})
        with urllib.request.urlopen(req, timeout=300) as r, open(dest, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)
        print(f"    {dest.stat().st_size / 1e6:.1f}MB")


def _round(g, step=1e-5):
    return shapely.set_precision(g, step)


def _clip(g):
    return shapely.clip_by_rect(g, *FRAME)


def prepare_japan():
    d = json.loads((RAW / "japan.geojson").read_text(encoding="utf-8"))
    prefs = []
    for f in d["features"]:
        g = shape(f["geometry"])
        if not g.is_valid:
            g = shapely.make_valid(g)
        g = _clip(g)
        if not g.is_empty:
            prefs.append(g)
    land = unary_union(prefs)
    # 県どうしの境 = 全県の輪郭（ノードを入れて重複を除く）から、陸全体の輪郭（海岸線＋範囲の枠）を引く
    all_lines = unary_union([p.boundary for p in prefs])
    inner = all_lines.difference(land.boundary)
    inner = linemerge(inner) if not inner.is_empty else inner
    n1 = save_features(OUT / "land.geojson", [(_round(land), {})])
    n2 = save_features(OUT / "pref_border.geojson", [(_round(inner), {})])
    print(f"  land {n1}件、pref_border {n2}件（{len(getattr(inner, 'geoms', [inner]))}本）")


def prepare_muni():
    polys = []
    for p in MUNI_PREFS:
        path = RAW / f"N03-21_{p:02d}_210101.json"
        if not path.exists():
            print(f"  (市区町村界: {path.name} がない)")
            continue
        for f in json.loads(path.read_text(encoding="utf-8"))["features"]:
            g = shape(f["geometry"])
            if not g.is_valid:
                g = shapely.make_valid(g)
            polys.append(g)
    if not polys:
        return
    land = unary_union(polys)
    lines = unary_union([g.boundary for g in polys])
    # 海岸線と、対象県の外側の縁（約90m以内）を除く。県が別々に簡略化されていてもずれを拾わない
    inner = lines.difference(land.boundary.buffer(0.0008))
    inner = linemerge(inner) if not inner.is_empty else inner
    n = save_features(OUT / "muni_border.geojson", [(_round(inner), {})])
    print(f"  muni_border {n}件（{len(getattr(inner, 'geoms', [inner]))}本、{len(polys)}市区町村）")


def prepare_net():
    rail, road = [], []
    for f in json.loads((RAW / "ne_10m_railroads.geojson").read_text(encoding="utf-8"))["features"]:
        if not f["geometry"] or f["properties"].get("featurecla") != "Railroad":
            continue
        sr = f["properties"].get("scalerank", 99)
        if sr > RAIL_CLS2_MAX:
            continue
        g = _clip(shape(f["geometry"]))
        if not g.is_empty:
            rail.append((_round(g), {"cls": 1 if sr <= RAIL_CLS1_MAX else 2}))
    for f in json.loads((RAW / "ne_10m_roads.geojson").read_text(encoding="utf-8"))["features"]:
        if not f["geometry"]:
            continue
        p = f["properties"]
        t, sr = p.get("type"), p.get("scalerank", 99)
        if t == "Major Highway":
            cls = 1 if p.get("expressway") == 1 else 2
        elif t == "Road" and sr <= 4:
            cls = 2
        elif t == "Unknown" and sr <= ROAD_CLS3_MAX:
            cls = 3
        else:
            continue
        g = _clip(shape(f["geometry"]))
        if not g.is_empty:
            road.append((_round(g), {"cls": cls}))
    print(f"  rail {save_features(OUT / 'rail.geojson', rail)}件、road {save_features(OUT / 'road.geojson', road)}件")


def prepare():
    OUT.mkdir(parents=True, exist_ok=True)
    for name in ("japan.geojson", "ne_10m_railroads.geojson", "ne_10m_roads.geojson"):
        if not (RAW / name).exists():
            sys.exit(f"{RAW / name} がありません。先に python3 a.py fetch を実行してください。")
    prepare_japan()
    prepare_muni()
    prepare_net()
    print(f"中間形式を {OUT} に書きました。次は python3 build.py --source a")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["fetch", "prepare", "all"])
    ap.add_argument("--force", action="store_true", help="取得済みでも取り直す")
    a = ap.parse_args()
    if a.cmd in ("fetch", "all"):
        fetch(a.force)
    if a.cmd in ("prepare", "all"):
        prepare()


if __name__ == "__main__":
    main()

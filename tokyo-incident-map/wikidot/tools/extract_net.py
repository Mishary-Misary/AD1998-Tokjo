"""Natural Earth 10m の鉄道・道路から、幹線だけを取り出して net.json に書く。

入力:  ne_10m_railroads.geojson、ne_10m_roads.geojson（nvkelso/natural-earth-vector、パブリックドメイン）
出力:  net.json（経度・緯度を小数3桁にした折れ線。リポジトリに入れるのはこれだけ）
使い方: python3 -I wikidot/tools/extract_net.py <railroads.geojson> <roads.geojson> [余白 出力名]
        既定は net.json（Wikidot版。ストーリーの地図の四方に25%）。単体SVG用は「1.0 net_wide.json」（四方に100%）

選び方
  鉄道: scalerank <= 7（新幹線・主要幹線。ローカル線は省く）
  道路: type が Major Highway（高速道路・主要国道）。scalerank 4以下の Road も1級として加える
  範囲: 地図の描画範囲（経度135.7〜142.9、緯度33.54〜39.36）に少しでもかかるもの
"""
import json
import sys
from pathlib import Path
from shapely.geometry import shape, box, LineString, MultiLineString

STORY = (136.9, 141.7, 34.5085, 38.3915)      # 西・東・南・北
TOL = 0.004


def set_clip(margin):
    global CLIP
    w, e, s, n = STORY
    dw, dh = (e - w) * margin, (n - s) * margin
    CLIP = box(w - dw, s - dh, e + dw, n + dh)


set_clip(0.25)


def lines(geom):
    g = geom.intersection(CLIP)
    if g.is_empty:
        return []
    parts = [g] if g.geom_type == "LineString" else [p for p in getattr(g, "geoms", []) if p.geom_type == "LineString"]
    out = []
    for p in parts:
        p = p.simplify(TOL, preserve_topology=False)
        if p.length > 0.02:
            out.append([[round(x, 3), round(y, 3)] for x, y in p.coords])
    return out


def pick(path, keep):
    res = []
    for f in json.load(open(path, encoding="utf-8"))["features"]:
        if f["geometry"] and keep(f["properties"]):
            res += lines(shape(f["geometry"]))
    return res


if __name__ == "__main__":
    rail = pick(sys.argv[1], lambda p: p["scalerank"] <= 7)
    road = pick(sys.argv[2], lambda p: p["type"] == "Major Highway" or (p["type"] == "Road" and p["scalerank"] <= 4))
    if len(sys.argv) > 3:
        set_clip(float(sys.argv[3]))
        rail = pick(sys.argv[1], lambda p: p["scalerank"] <= 7)
        road = pick(sys.argv[2], lambda p: p["type"] == "Major Highway" or (p["type"] == "Road" and p["scalerank"] <= 4))
    out = Path(__file__).resolve().parent / (sys.argv[4] if len(sys.argv) > 4 else "net.json")
    out.write_text(json.dumps({"rail": rail, "road": road}, separators=(",", ":")), encoding="utf-8")
    print(len(rail), len(road), sum(map(len, rail)), sum(map(len, road)), out.stat().st_size)

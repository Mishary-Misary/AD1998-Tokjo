"""地球地図日本（dataofjapan/land の japan.geojson）から、背景用の海岸線・都県界の SVG パスを作る。

出力は 0〜3750 の正方形座標。ストーリーの地図（経度136.9〜141.7）の四方に25%ずつ足した範囲
（経度135.7〜142.9、緯度39.362〜33.538）で、x = (経度-135.7)/7.2*3750, y = (39.362-緯度)/5.824*3750。
単位あたりの縮尺は従来の2500座標（4.8度）と同じ。パスは相対座標の整数で書き、ソースの大きさを抑える。
"""
import json
from shapely.geometry import shape, box
from shapely.ops import unary_union

WEST, EAST, NORTH, SOUTH = 135.7, 142.9, 39.3623, 33.5377
SIZE = 3750
STORY = dict(west=136.9, east=141.7, north=38.3915, south=34.5085)   # ストーリーの地図（座標2500四方の元）


def set_frame(margin):
    """描画範囲を、ストーリーの地図の四方に margin（幅・高さに対する割合）ずつ足した範囲にする。
    既定は0.25（Wikidot版）。単位あたりの縮尺は変わらない（ストーリーの地図は常に2500）。"""
    global WEST, EAST, NORTH, SOUTH, SIZE
    dw, dh = (STORY["east"] - STORY["west"]) * margin, (STORY["north"] - STORY["south"]) * margin
    WEST, EAST = STORY["west"] - dw, STORY["east"] + dw
    NORTH, SOUTH = STORY["north"] + dh, STORY["south"] - dh
    SIZE = round(2500 * (1 + 2 * margin))


def to_xy(lng, lat):
    return (lng - WEST) / (EAST - WEST) * SIZE, (NORTH - lat) / (NORTH - SOUTH) * SIZE


def load(geojson_path, tolerance=0.006):
    data = json.load(open(geojson_path, encoding="utf-8"))
    pad = 0.06
    clip = box(WEST - pad, SOUTH - pad, EAST + pad, NORTH + pad)
    prefs = []
    for f in data["features"]:
        g = shape(f["geometry"])
        if not g.intersects(clip):
            continue
        g = g.intersection(clip).simplify(tolerance, preserve_topology=True)
        if g.is_empty:
            continue
        prefs.append((f["properties"]["nam_ja"], g))
    return prefs


def rings(geom, min_area=6e-5):
    polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms) if hasattr(geom, "geoms") else []
    for p in polys:
        if p.geom_type != "Polygon" or p.area < min_area:  # 極小の島は省く
            continue
        yield list(p.exterior.coords)
        for hole in p.interiors:
            yield list(hole.coords)


def path_from_rings(ring_list, close=True):
    """相対座標・整数の path d を返す。"""
    parts, last = [], (0, 0)
    for ring in ring_list:
        pts = [tuple(round(v) for v in to_xy(*c)) for c in ring]
        # 連続する同一点を落とす
        dedup = [pts[0]] + [q for p, q in zip(pts, pts[1:]) if q != p]
        if len(dedup) < 3:
            continue
        x0, y0 = dedup[0]
        parts.append(f"M{x0} {y0}")
        cx, cy = x0, y0
        seg = []
        for x, y in dedup[1:]:
            seg.append(f"{x - cx} {y - cy}")
            cx, cy = x, y
        parts.append("l" + " ".join(seg).replace(" -", "-"))
        if close:
            parts.append("z")
    return "".join(parts)


def build(geojson_path):
    prefs = load(geojson_path)
    land = unary_union([g for _, g in prefs])
    # 陸地の塗り
    fill_d = path_from_rings(rings(land))
    # 海岸線は陸地の外周。範囲の枠は描画範囲の外に出る
    coast_d = path_from_rings(rings(land), close=True)
    # 都県界: 各県の外周（共有する境界は二重になるが、細い破線なので問題にならない）
    border_rings = []
    for name, g in prefs:
        border_rings += list(rings(g.simplify(0.012, preserve_topology=True), 2e-4))
    border_d = path_from_rings(border_rings)
    return {"fill": fill_d, "coast": coast_d, "border": border_d, "prefs": [n for n, _ in prefs]}


if __name__ == "__main__":
    import sys
    r = build(sys.argv[1])
    print({k: (len(v) if isinstance(v, str) else v) for k, v in r.items()})


def lines_path(lines):
    """折れ線（[[lng,lat],…]の列）→ 相対座標・整数の開いた path d"""
    parts, cx, cy = [], 0, 0
    for ln in lines:
        pts = [tuple(round(v) for v in to_xy(*c)) for c in ln]
        dedup = [pts[0]] + [q for p, q in zip(pts, pts[1:]) if q != p]
        if len(dedup) < 2:
            continue
        x0, y0 = dedup[0]
        parts.append(f"M{x0} {y0}")
        cx, cy = x0, y0
        seg = []
        for x, y in dedup[1:]:
            seg.append(f"{x - cx} {y - cy}")
            cx, cy = x, y
        parts.append("l" + " ".join(seg).replace(" -", "-"))
    return "".join(parts)

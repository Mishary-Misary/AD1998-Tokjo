#!/usr/bin/env python3
"""中間形式（data/<手法>/）から、窓ごとの SVG を書き出す。手法AもBも、ここは共通。

使い方
  python3 build.py --source a                       # 全部の窓（japan, kanto, tokyo, master）
  python3 build.py --source b --window master,tokyo
  python3 build.py --source a --window master --hide road --show places-3

出力  out/<手法>/<窓>/tokyo-incident-map.svg（全部入り）と、out/<手法>/<窓>/layers/NN-<層>.svg（層ごと、1行）
座標は WORLD 座標（lib/geo.py）。どの窓でも、同じ地点は同じ座標になる。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import numpy as np  # noqa: E402
import shapely  # noqa: E402
from shapely import clip_by_rect  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

from config import LAYER_ORDER, WINDOWS  # noqa: E402
from lib import geo, lod, svgw  # noqa: E402
from lib.dataset import Dataset  # noqa: E402

CREDIT = {
    "a": "海岸線・都県界：地球地図日本（国土地理院）／鉄道・道路：Natural Earth／市区町村界：国土数値情報（行政区域、国土交通省）を"
         "スマートニュース メディア研究所が簡略化したもの。いずれも加工して作成。",
    "b": "国土地理院最適化ベクトルタイルを加工して作成。",
}


def _polys(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for gg in getattr(g, "geoms", []) for p in _polys(gg)]


def _lines(g):
    if g.is_empty:
        return []
    if g.geom_type == "LineString":
        return [g]
    if g.geom_type == "LinearRing":
        return [g]
    return [l for gg in getattr(g, "geoms", []) for l in _lines(gg)]


def _world(coords):
    a = np.asarray(coords, dtype=float)[:, :2]
    x, y = geo.lonlat_to_world(a[:, 0], a[:, 1])
    return np.column_stack([x, y])


def _inter(a, b):
    """bbox（西,南,東,北）の共通部分。無ければ None"""
    if b is None:
        return a
    w, s, e, n = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    return (w, s, e, n) if w < e and s < n else None


def land_rings(ds, win, clip):
    geoms = []
    for g, _ in ds.land:
        if not g.is_valid:
            g = shapely.make_valid(g)
        c = clip_by_rect(g, *clip)
        if not c.is_empty:
            geoms.append(c)
    if not geoms:
        return []
    rings = []
    for poly in _polys(unary_union(geoms)):
        for ring in [poly.exterior, *poly.interiors]:
            s = lod.simplify_ring(_world(ring.coords), win.profile)
            if s is None:
                continue
            tol = float(win.profile.tol(s[:1, 0], s[:1, 1])[0])
            if lod.ring_area(s) < (3 * tol) ** 2:        # 許容誤差の3倍より小さい島・湖は省く
                continue
            rings.append(s)
    return rings


def simplified_lines(geoms, win, clip, extra=None):
    box = _inter(clip, extra)
    if box is None:
        return []
    out = []
    for g in geoms:
        c = clip_by_rect(g, *box)
        for ln in _lines(c):
            if len(ln.coords) < 2:
                continue
            w = _world(ln.coords)
            tolv = win.profile.tol(w[:, 0], w[:, 1])
            if max(np.ptp(w[:, 0]), np.ptp(w[:, 1])) < 2 * float(tolv.mean()):   # 小さすぎて見えない線は省く
                continue
            s = lod.simplify_line(w, win.profile)
            if len(s) >= 2:
                out.append(s)
    return out


def load_labels():
    tools = HERE.parent / "wikidot" / "tools"
    try:
        sys.path.insert(0, str(tools))
        from places import PLACES, PLACES_FAR  # type: ignore
        import json
        data = json.loads((tools / "data.json").read_text(encoding="utf-8"))
    except Exception as e:  # 道具だけ別の場所に置いた場合
        print(f"  (地名・県名は省略: {e})")
        return [], []
    places = list({n: (n, lo, la, t) for n, lo, la, t in PLACES + PLACES_FAR}.values())
    prefs = []
    for p in data["markers"]["prefs"]:
        lon, lat = geo.story_p_to_lonlat(*p["p"])
        prefs.append((p["name"], lon, lat))
    return prefs, places


def build_window(win, ds, source, out_root, prefs, places, hide, show, write_layers=True):
    vb = win.frame.viewbox()
    s = vb[2] / svgw.NOMINAL_PX * win.px_mult           # 1px あたりの座標
    clip = win.frame.padded(win.pad).bbox
    nd = win.nd
    sel = win.layers
    layers, stats = [], {}

    def add(lid, label, body, nverts=None):
        hidden = (lid in win.hidden or lid in hide) and lid not in show
        layers.append(svgw.Layer(lid, label, body, hidden))
        stats[lid] = (len(body), nverts)

    names = {lid: lab for lid, _, lab in LAYER_ORDER}
    rings = None
    for lid, _, _ in LAYER_ORDER:
        if lid not in sel:
            continue
        label = names[lid]
        sp = sel[lid]
        if lid == "sea":
            x0, y0, w, h = vb
            pad = win.pad
            add(lid, label, f"<rect x='{svgw.fmt(x0 - w * pad, 1)}' y='{svgw.fmt(y0 - h * pad, 1)}' "
                            f"width='{svgw.fmt(w * (1 + 2 * pad), 1)}' height='{svgw.fmt(h * (1 + 2 * pad), 1)}'/>")
        elif lid in ("land", "coast"):
            if ds.land is None:
                continue
            if rings is None:
                rings = land_rings(ds, win, clip)
            if lid == "land":
                add(lid, label, f"<path d='{svgw.rings_d(rings, nd)}'/>", sum(len(r) for r in rings))
            elif ds.coast is not None:
                ls = simplified_lines([g for g, _ in ds.coast], win, clip)
                add(lid, label, f"<path d='{svgw.lines_d(ls, nd)}'/>", sum(len(l) for l in ls))
            else:
                add(lid, label, f"<path d='{svgw.rings_d(rings, nd)}'/>", sum(len(r) for r in rings))
        elif lid in ("border-pref", "border-muni"):
            items = ds.pref_border if lid == "border-pref" else ds.muni_border
            if items is None:
                continue
            ls = simplified_lines([g for g, _ in items], win, clip, sp.bbox)
            add(lid, label, f"<path d='{svgw.lines_d(ls, nd)}'/>", sum(len(l) for l in ls))
        elif lid in ("rail", "road"):
            data = ds.rail if lid == "rail" else ds.road
            if data is None:
                continue
            body, nv = [], 0
            for cls in sorted(sp.classes or {}):
                ls = simplified_lines(data.get(cls, []), win, clip, sp.classes[cls])
                if ls:
                    body.append(f"<path class='c{cls}' d='{svgw.lines_d(ls, nd)}'/>")
                    nv += sum(len(l) for l in ls)
            add(lid, label, "\n".join(body), nv)
        elif lid == "prefs":
            items = [svgw.pref_label(n, *geo.lonlat_to_world(lo, la), nd=nd) for n, lo, la in prefs if win.frame.contains(lo, la)]
            add(lid, label, "".join(items), len(items))
        elif lid.startswith("places-"):
            tier = int(lid.split("-")[1])
            items = [svgw.place_label(n, *geo.lonlat_to_world(lo, la), f"pl{tier}", s, nd)
                     for n, lo, la, t in places if t == tier and win.frame.contains(lo, la)]
            add(lid, label, "".join(items), len(items))

    rules = svgw.style_rules(s)
    meta = {
        "geo-lon0": geo.LON0, "geo-lat0": geo.LAT0, "geo-phi0": geo.PHI0, "geo-k": geo.K,
        "geo-formula": "x=(lon-lon0)*cos(phi0)*k, y=(lat0-lat)*k",
        "frame-west-east-south-north": ",".join(str(v) for v in (win.frame.west, win.frame.east, win.frame.south, win.frame.north)),
        "source": source, "window": win.name, "decimals": nd,
    }
    desc = f"{win.title}。座標は WORLD 座標（1単位=緯度0.001度）。細かさ：{win.profile.describe()}。{CREDIT[source]}"
    title = f"東京事変 災害拡散マップ 地図素材（{win.title}・手法{source.upper()}）"
    out = out_root / win.name
    out.mkdir(parents=True, exist_ok=True)
    (out / "tokyo-incident-map.svg").write_text(
        svgw.combined_svg(vb, svgw.NOMINAL_PX, layers, rules, title, desc, meta), encoding="utf-8")
    if write_layers:
        (out / "layers").mkdir(exist_ok=True)
        fn = {lid: f for lid, f, _ in LAYER_ORDER}
        for l in layers:
            (out / "layers" / f"{fn[l.id]}.svg").write_text(svgw.layer_svg(vb, svgw.NOMINAL_PX, l, rules, meta), encoding="utf-8")
    return stats, out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", choices=["a", "b"], default="a")
    ap.add_argument("--window", default="all", help="japan,kanto,tokyo,master のカンマ区切り。all で全部")
    ap.add_argument("--data", help="中間形式のフォルダ（既定 data/<手法>）")
    ap.add_argument("--out", help="出力先（既定 out/<手法>）")
    ap.add_argument("--hide", default="", help="非表示にする層（カンマ区切り）")
    ap.add_argument("--show", default="", help="表示にする層（既定で非表示の層を出す）")
    ap.add_argument("--no-layers", action="store_true", help="層ごとのファイルを書かない")
    a = ap.parse_args()

    data = Path(a.data) if a.data else HERE / "data" / a.source
    out_root = Path(a.out) if a.out else HERE / "out" / a.source
    if not data.exists():
        sys.exit(f"{data} がありません。先に {'a.py fetch / a.py prepare' if a.source == 'a' else 'b.py fetch'} を実行してください。")
    ds = Dataset(data)
    print(f"中間形式 {data}: {', '.join(ds.available()) or '(空)'}")
    prefs, places = load_labels()
    names = list(WINDOWS) if a.window == "all" else a.window.split(",")
    hide, show = set(filter(None, a.hide.split(","))), set(filter(None, a.show.split(",")))
    for name in names:
        if name not in WINDOWS:
            sys.exit(f"窓 {name} はありません（{', '.join(WINDOWS)}）")
        stats, out = build_window(WINDOWS[name], ds, a.source, out_root, prefs, places, hide, show, not a.no_layers)
        total = (out / "tokyo-incident-map.svg").stat().st_size
        print(f"[{name}] {out / 'tokyo-incident-map.svg'}  全部入り {total / 1024:.0f}KB")
        for lid, (nb, nv) in stats.items():
            print(f"    {lid:12s} {nb / 1024:7.1f}KB" + (f"  頂点/件数 {nv}" if nv is not None else ""))


if __name__ == "__main__":
    main()

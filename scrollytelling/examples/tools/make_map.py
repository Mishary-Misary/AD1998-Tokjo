"""見本の地図SVGを、Japan_map_svg/svgkit の出力から作る。

  ../map-{light,dark}.svg        常に出す層：海、陸、海岸線、都県界、高速道路、JR
  ../map-near-{light,dark}.svg   寄った章だけの層：幹線道路、JR以外の鉄道、区市町村界
  ../map-area-{light,dark}.svg   23区の範囲（引いた章だけ）
  標準出力                       Wikidot の [[module CSS]] に書く url("data:…") を3行（常に・寄り・区部）

使い方: python3 -I make_map.py             （地図を作る。外部ライブラリ不要）
        python3 -I make_map.py --wards 13.json
            23区の外周 wards23.json を作り直す。13.json は smartnews-smri/japan-topography の
            data/municipality/geojson/s0010/N03-21_13_210101.json

素材
  線と細かい陸：out/b/tokyo（国土地理院最適化ベクトルタイル由来）
  遠い陸と海岸：out/a/tokyo（地球地図日本）。out/b の陸は東京駅から約39kmの外が抜けているため、
                円の内側は b、外側は a を使う。out/b を取り直したら、この合成は不要になる。
座標は svgkit の WORLD 座標（x=(経度-139)*cos36°*1000, y=(36-緯度)*1000）。
簡略化は svgkit の「中心ほど細かく」にならい、4章の舞台に近いほど細かくする。

出典（地図を載せるページに必ず書く）
  国土地理院最適化ベクトルタイル（試験公開）を加工して作成。海岸の遠い部分は地球地図日本（国土地理院）を加工
  23区の外周：国土数値情報（行政区域、国土交通省）を smartnews-smri/japan-topography が簡略化したものを加工
"""
import argparse
import json
import math
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
KIT = HERE.parents[2] / "Japan_map_svg/svgkit/out"
K = math.cos(math.radians(36)) * 1000

# 切り出す正方形。svgkit の tokyo の窓（y=0〜800）の高さに合わせる
X0, Y0, SIDE = 101.0, 0.0, 800.0


def world(lon, lat):
    return (lon - 139) * K, (36 - lat) * 1000


def place(lon, lat):
    """経度・緯度 → 正方形の中の位置（0〜1）。"""
    x, y = world(lon, lat)
    return (x - X0) / SIDE, (y - Y0) / SIDE


# 寄る章の中心（都心、浅草・秋葉原、渋谷）。ここに近いほど細かく残す
FOCI = [world(139.761, 35.681), world(139.785, 35.705), world(139.7016, 35.658)]
NEAR_BOX = (420, 160, 790, 490)      # 寄った章だけの層を持つ範囲
GSI = (*world(139.767, 35.681), 346)  # out/b の陸がある円（中心と半径）


def tolerance(p, near, far, r0=80, r1=280):
    d = min(math.dist(p, f) for f in FOCI)
    t = min(1, max(0, (d - r0) / (r1 - r0)))
    return near * (far / near) ** t


def rings(d):
    """svgkit が書く M / l / z だけのパスを、頂点列に戻す。"""
    out, pts, x, y, cmd = [], [], 0.0, 0.0, "M"
    tok = re.findall(r"[Mlz]|-?\d*\.?\d+", d)
    i = 0
    while i < len(tok):
        t = tok[i]
        if t == "z":
            if pts:
                out.append(pts + pts[:1])
            pts, i = [], i + 1
            continue
        if t in "Ml":
            if t == "M" and pts:
                out.append(pts)
                pts = []
            cmd, i = t, i + 1
            continue
        a, b = float(t), float(tok[i + 1])
        x, y = (a, b) if cmd == "M" else (round(x + a, 2), round(y + b, 2))
        pts.append((x, y))
        i += 2
    if pts:
        out.append(pts)
    return out


def layer(source, name, cls=None):
    text = next((KIT / source / "tokyo/layers").glob(f"*-{name}.svg")).read_text(encoding="utf-8")
    pat = rf"class='{cls}' d='([^']*)'" if cls else r" d='([^']*)'"
    return [r for d in re.findall(pat, text) for r in rings(d)]


def split(lines, keep):
    """keep(p) が真の点が続く部分に分ける（境目の外側の1点は残す）。"""
    out = []
    for line in lines:
        cur = []
        for i, p in enumerate(line):
            if keep(p) or (i and keep(line[i - 1])) or (i + 1 < len(line) and keep(line[i + 1])):
                cur.append(p)
            elif cur:
                out.append(cur)
                cur = []
        if cur:
            out.append(cur)
    return [l for l in out if len(l) > 1]


def inside(box):
    x0, y0, x1, y1 = box
    return lambda p: x0 <= p[0] <= x1 and y0 <= p[1] <= y1


WINDOW = (X0, Y0, X0 + SIDE, Y0 + SIDE)


def chain(lines):
    """端点がつながる線分を1本にまとめる（出力と簡略化の無駄を減らす）。"""
    ends, used = {}, [False] * len(lines)
    for i, l in enumerate(lines):
        ends.setdefault(l[0], []).append(i)
        ends.setdefault(l[-1], []).append(i)
    out = []
    for i, l in enumerate(lines):
        if used[i]:
            continue
        used[i], cur = True, list(l)
        for _ in range(2):
            while True:
                j = next((j for j in ends.get(cur[-1], []) if not used[j]), None)
                if j is None:
                    break
                used[j] = True
                nxt = lines[j] if lines[j][0] == cur[-1] else lines[j][::-1]
                cur += nxt[1:]
            cur.reverse()
        out.append(cur)
    return out


def simplify(pts, near, far):
    """Douglas–Peucker。許容誤差は頂点ごと。"""
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    norm = math.hypot(bx - ax, by - ay)
    best, at = 1.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = math.hypot(px - ax, py - ay) if norm == 0 else abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / norm
        r = d / tolerance(pts[i], near, far)
        if r > best:
            best, at = r, i
    if not at:
        return [pts[0], pts[-1]]
    return simplify(pts[: at + 1], near, far)[:-1] + simplify(pts[at:], near, far)


def num(v):
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s.replace("0.", ".", 1) if s.startswith(("0.", "-0.")) else s


def to_d(lines, closed=False):
    out = []
    for l in lines:
        pts = [(round(x - X0, 1), round(y - Y0, 1)) for x, y in l]
        rel = " ".join(f"{num(b[0] - a[0])} {num(b[1] - a[1])}" for a, b in zip(pts, pts[1:]) if a != b)
        if rel:
            out.append(f"M{num(pts[0][0])} {num(pts[0][1])}l{rel}{'z' if closed else ''}")
    return "".join(out).replace(" -", "-")


def thin(lines, near, far, min_len=0):
    out = []
    for l in chain(lines):
        if sum(math.dist(a, b) for a, b in zip(l, l[1:])) >= min_len:
            out.append(simplify(l, near, far))
    return to_d(out)


def polygons(source):
    """陸。小さすぎる島は省く。"""
    out = []
    for r in layer(source, "land"):
        xs, ys = [p[0] for p in r], [p[1] for p in r]
        if max(xs) < X0 or min(xs) > X0 + SIDE or max(ys) < Y0 or min(ys) > Y0 + SIDE:
            continue
        if max(max(xs) - min(xs), max(ys) - min(ys)) < 3:
            continue
        half = len(r) // 2
        s = simplify(r[: half + 1], 0.45, 1.6)[:-1] + simplify(r[half:], 0.45, 1.6)[:-1]
        if len(s) > 2:
            out.append(s)
    return to_d(out, closed=True)


THEMES = {
    "light": dict(sea="#D9DDE3", land="#FFFFFF", coast="#6B7280", pref="#858D9A", muni="#B4BAC4",
                  road="#D9DDE3", highway="#B4BAC4", jr="#858D9A", rail="#B4BAC4", area="#B3261E"),
    "dark": dict(sea="#121417", land="#1D2025", coast="#858D9A", pref="#6B7280", muni="#4A515C",
                 road="#363B43", highway="#4A515C", jr="#858D9A", rail="#4A515C", area="#FFB4AB"),
}


def doc(body):
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {int(SIDE)} {int(SIDE)}' width='2400' height='2400' "
            f"fill='none' stroke-linecap='round' stroke-linejoin='round'>{body}</svg>")


def stroke(d, color, width, extra=""):
    return f"<path d='{d}' stroke='{color}' stroke-width='{width}'{extra}/>"


def build():
    cx, cy, r = GSI
    in_gsi = lambda p: math.dist(p, (cx, cy)) <= r
    win = inside(WINDOW)
    coast_near = split(layer("b", "coast"), lambda p: in_gsi(p) and win(p))
    coast_far = split(layer("a", "coast"), lambda p: not in_gsi(p) and win(p))
    g = dict(
        land_a=polygons("a"), land_b=polygons("b"),
        coast=thin(coast_near + coast_far, 0.45, 1.6),
        pref=thin(split(layer("b", "border-pref"), win), 0.7, 2.5, 3),
        highway=thin(split(layer("b", "road", "c1"), win), 0.6, 2.5, 7),
        jr=thin(split(layer("b", "rail", "c1"), win), 0.6, 2.5, 7),
        road=thin(split(layer("b", "road", "c2"), inside(NEAR_BOX)), 0.7, 2.0, 6),
        rail=thin(split(layer("b", "rail", "c2"), inside(NEAR_BOX)), 0.6, 2.0, 6),
        muni=thin(split(layer("b", "border-muni"), inside(NEAR_BOX)), 0.6, 2.0, 3),
    )
    wards = json.loads((HERE / "wards23.json").read_text())
    area = to_d([[world(*p) for p in ring] for ring in wards], closed=True)

    # 円の内側は b、外側は a。境目に海色の筋が出ないように、少し重ねる
    s = int(SIDE)
    clip = (f"<clipPath id='o'><path clip-rule='evenodd' d='M0 0H{s}V{s}H0z"
            f"M{num(cx - X0 - r + 2)} {num(cy - Y0)}a{r - 2} {r - 2} 0 1 0 {2 * r - 4} 0a{r - 2} {r - 2} 0 1 0 {4 - 2 * r} 0z'/></clipPath>"
            f"<clipPath id='i'><circle cx='{num(cx - X0)}' cy='{num(cy - Y0)}' r='{r}'/></clipPath>")
    out = {}
    for theme, c in THEMES.items():
        out[theme] = {
            "": doc(
                f"{clip}<path d='M0 0H{s}V{s}H0z' fill='{c['sea']}'/>"
                f"<g fill='{c['land']}'><path clip-path='url(#o)' d='{g['land_a']}'/>"
                f"<path clip-path='url(#i)' d='{g['land_b']}'/></g>"
                + stroke(g["highway"], c["highway"], 0.65)
                + stroke(g["jr"], c["jr"], 0.6)
                + stroke(g["pref"], c["pref"], 0.6, " stroke-dasharray='3 2'")
                + stroke(g["coast"], c["coast"], 0.55)),
            "near": doc(
                stroke(g["muni"], c["muni"], 0.35, " stroke-dasharray='1.5 1.2'")
                + stroke(g["road"], c["road"], 0.6)
                + stroke(g["rail"], c["rail"], 0.45)),
            "area": doc(f"<path d='{area}' fill='{c['area']}' fill-opacity='.1' stroke='{c['area']}' stroke-width='1.6'/>"),
        }
    return out


def outline(features):
    """隣り合う区は頂点を共有する。1回だけ現れる辺をつなぐと外周になる。"""
    edges = {}
    for f in features:
        code = f["properties"].get("N03_007") or ""
        if not ("13101" <= code <= "13123"):
            continue
        geom = f["geometry"]
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for poly in polys:
            ring = [tuple(round(v, 5) for v in p[:2]) for p in poly[0]]
            for a, b in zip(ring, ring[1:]):
                key = frozenset((a, b))
                edges[key] = None if key in edges else (a, b)
    lines = chain([list(e) for e in edges.values() if e])
    big = [l for l in lines if len(l) > 3 and max(p[0] for p in l) - min(p[0] for p in l) > 0.04]
    return [[list(p) for p in l] for l in big]


def data_uri(s):
    s = s.replace("%", "%25").replace("#", "%23").replace("<", "%3C").replace(">", "%3E")
    return f'url("data:image/svg+xml,{s}")'


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--wards", type=Path, help="東京都の区市町村 GeoJSON から wards23.json を作り直す")
    a = ap.parse_args()
    if a.wards:
        rings23 = outline(json.loads(a.wards.read_text(encoding="utf-8"))["features"])
        (HERE / "wards23.json").write_text(json.dumps(rings23, separators=(",", ":")) + "\n", encoding="utf-8")
    themes = build()
    for theme, layers in themes.items():
        for name, s in layers.items():
            (OUT / f"map-{name + '-' if name else ''}{theme}.svg").write_text(s, encoding="utf-8")
    for s in themes["light"].values():
        print(data_uri(s))

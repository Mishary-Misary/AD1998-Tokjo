"""見本用の小さな地図SVGを作る。

Japan_map_svg/svgkit の出力（手法A・関東の窓）から東京周辺だけを切り出して間引き、
  ../map-light.svg  ../map-dark.svg   … HTML の見本が読む
  標準出力                             … Wikidot の [[module CSS]] に書く url("data:…")
を出力する。外部ライブラリは使わない。

使い方: python3 -I make_map.py

出典（地図を載せるページに必ず書く）
  海岸線：地球地図日本（国土地理院）を加工
  区市町村界：国土数値情報（行政区域、国土交通省）を smartnews-smri/japan-topography が簡略化したものを加工
"""
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
LAYERS = ROOT / "Japan_map_svg/svgkit/out/a/kanto/layers"

# 切り出す正方形（svgkit の座標。x=(経度-139)*cos36*1000, y=(36-緯度)*1000）
K = math.cos(math.radians(36)) * 1000
CX, CY = (139.70 - 139) * K, (36 - 35.70) * 1000
SIDE = 1200
X0, Y0 = CX - SIDE / 2, CY - SIDE / 2


def place(lon, lat):
    """経度・緯度 → 正方形の中の位置（0〜1）。"""
    return ((lon - 139) * K - X0) / SIDE, ((36 - lat) * 1000 - Y0) / SIDE


def rings(path_d):
    """svgkit が書く M / l / z だけのパスを、頂点列に戻す。"""
    out, pts, x, y, cmd = [], [], 0.0, 0.0, "M"
    tok = re.findall(r"[Mlz]|-?\d*\.?\d+", path_d)
    i = 0
    while i < len(tok):
        t = tok[i]
        if t == "z":
            out.append((pts, True))
            pts, i = [], i + 1
            continue
        if t in "Ml":
            if t == "M" and pts:
                out.append((pts, False))
                pts = []
            cmd, i = t, i + 1
            continue
        a, b = float(t), float(tok[i + 1])
        x, y = (a, b) if cmd == "M" else (x + a, y + b)
        pts.append((x, y))
        i += 2
    if pts:
        out.append((pts, False))
    return out


def clip_polygon(pts, x0, y0, x1, y1):
    """Sutherland–Hodgman。"""
    for axis, limit, sign in ((0, x0, 1), (0, x1, -1), (1, y0, 1), (1, y1, -1)):
        src, pts = pts, []
        for i, p in enumerate(src):
            q = src[i - 1]
            pin, qin = (p[axis] - limit) * sign >= 0, (q[axis] - limit) * sign >= 0
            if pin != qin:
                t = (limit - q[axis]) / (p[axis] - q[axis])
                pts.append((q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t))
            if pin:
                pts.append(p)
        if not pts:
            return []
    return pts


def simplify(pts, tol):
    """Douglas–Peucker。"""
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    norm = math.hypot(bx - ax, by - ay)
    best, at = 0.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = math.hypot(px - ax, py - ay) if norm == 0 else abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / norm
        if d > best:
            best, at = d, i
    if best <= tol:
        return [pts[0], pts[-1]]
    return simplify(pts[: at + 1], tol)[:-1] + simplify(pts[at:], tol)


def num(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def to_d(pts, closed):
    pts = [(round(x - X0, 1), round(y - Y0, 1)) for x, y in pts]
    seg = [f"M{num(pts[0][0])} {num(pts[0][1])}l"]
    seg.append(" ".join(f"{num(b[0] - a[0])} {num(b[1] - a[1])}" for a, b in zip(pts, pts[1:])))
    return "".join(seg).replace(" -", "-") + ("z" if closed else "")


def layer(name):
    text = (LAYERS / f"{name}.svg").read_text(encoding="utf-8")
    return [r for d in re.findall(r" d='([^']*)'", text) for r in rings(d)]


def land():
    out, seen = [], set()
    for pts, _ in layer("01-land"):
        c = clip_polygon(pts, X0, Y0, X0 + SIDE, Y0 + SIDE)
        if len(c) < 4:
            continue
        key = (round(c[0][0]), round(c[0][1]), len(c))
        if key in seen:  # 同じパスが2回入っている
            continue
        seen.add(key)
        half = len(c) // 2
        s = simplify(c[: half + 1], 0.7)[:-1] + simplify(c[half:] + c[:1], 0.7)[:-1]
        w = max(p[0] for p in s) - min(p[0] for p in s)
        h = max(p[1] for p in s) - min(p[1] for p in s)
        if len(s) > 2 and max(w, h) > 3:
            out.append(to_d(s, True))
    return "".join(out)


def borders():
    """区界は、寄る範囲（東京都心のまわり）だけ残す。"""
    out = []
    for pts, _ in layer("03-border-muni"):
        if not any(abs(x - CX) < 260 and abs(y - CY) < 220 for x, y in pts):
            continue
        s = simplify(pts, 0.9)
        if len(s) > 1:
            out.append(to_d(s, False))
    return "".join(out)


def svg(sea, land_fill, border, coast):
    return (
        f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {SIDE} {SIDE}' width='2400' height='2400'>"
        f"<rect width='{SIDE}' height='{SIDE}' fill='{sea}'/>"
        f"<path d='{land()}' fill='{land_fill}' fill-rule='evenodd' stroke='{coast}' stroke-width='.6'/>"
        f"<path d='{borders()}' fill='none' stroke='{border}' stroke-width='.45'/></svg>"
    )


LIGHT = ("#D9DDE3", "#FFFFFF", "#D9DDE3", "#6B7280")  # sea, land, 区界, 海岸線
DARK = ("#121417", "#1D2025", "#363B43", "#858D9A")


def data_uri(s):
    s = s.replace("%", "%25").replace("#", "%23").replace("<", "%3C").replace(">", "%3E")
    return f'url("data:image/svg+xml,{s}")'


if __name__ == "__main__":
    here = Path(__file__).resolve().parent.parent
    (here / "map-light.svg").write_text(svg(*LIGHT), encoding="utf-8")
    (here / "map-dark.svg").write_text(svg(*DARK), encoding="utf-8")
    print(data_uri(svg(*LIGHT)))

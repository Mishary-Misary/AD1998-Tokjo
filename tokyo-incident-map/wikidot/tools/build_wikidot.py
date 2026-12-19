"""東京事変 災害拡散マップの Wikidot 版（JavaScript なし）を生成する。

入力:  tools/data.json（node wikidot/tools/extract_data.js で作る）と japan.geojson
出力:  tokyo-incident-map.wikidot.txt（Wikidot に貼るソース）
使い方（tokyo-incident-map/ で）:
    node wikidot/tools/extract_data.js
    python3 -I wikidot/tools/build_wikidot.py /path/to/japan.geojson

しくみ（詳細は ../README.md）
  - 章を縦に並べ、地図は position:sticky の固定ステージに置く。
  - ステージ内の要素を、章全体にかけた view-timeline（--story）で動かす。
      カメラ（--z と translate）、点の層の不透明度、融解域（clip-path の頂点補間）、HUD、ラベル。
  - 点は SVG のデータ URI（背景画像）。1点あたり約10バイトの「M x y h0」を丸い線端で描く。
  - 背景地図は物語の範囲の四方に25%ずつ足した150%の箱に描き、四辺をぼかす（画面が横長でも途切れない）。
  - カメラは章ごとに倍率と位置を持ち、章のあいだは keyframe ごとの animation-timing-function で
    加減速する。離れた章へは、いったん引いてから寄る「飛行」の中間 keyframe を挟む。
  - 地名は places.py の階層つきの表から、章ごとのカメラ位置で重なりを避けて選ぶ。
  - JavaScript、html ブロック、外部ファイルは使わない。
"""
import json
import math
import re
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import basemap  # noqa: E402
from places import PLACES  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT_DIR = HERE.parent
D = json.loads((HERE / "data.json").read_text(encoding="utf-8"))
N = D["N"]
CH = D["chapters"]
U = 1 / (N - 1)                     # 1章ぶんの進行度
FADE = 0.15 * U                     # 切替の半幅（章の0.15）
HALF = 0.18 * U                     # カメラが止まっている時間の半幅（章の0.18）。残りが移動の時間
LON0, LON_SPAN, LAT_N, LAT_SPAN = 136.9, 4.8, 38.3915, 3.883
PX = 1000                           # 層のSVGの座標系


# ---------------------------------------------------------------- 進行度の計算
def p_of(i):
    return i * U


def boundary(i):
    """章 i と i+1 の中間（ここで切り替える）"""
    return (i + 0.5) * U


def prog(t):
    """時刻（分）→ 進行度。章の時刻を結ぶ折れ線で補間する"""
    times = [c["time"] for c in CH]
    if t <= times[0]:
        return 0.0
    for i in range(1, N):
        if t <= times[i]:
            a, b = times[i - 1], times[i]
            return p_of(i - 1) + (t - a) / (b - a) * U
    return 1.0


def pct(p):
    s = f"{max(0.0, min(1.0, p)) * 100:.3f}".rstrip("0").rstrip(".")
    return s + "%"


def keyframes(name, knots):
    """knots: [(進行度, 宣言)]。昇順に整え、同じ宣言が続くところは1つにまとめる"""
    knots = sorted(knots, key=lambda k: k[0])
    fixed, last = [], -1.0
    for p, decl in knots:
        p = max(0.0, min(1.0, p))
        if p <= last:
            p = last + 0.00002
        fixed.append((p, decl))
        last = p
    if fixed[0][0] > 0:
        fixed.insert(0, (0.0, fixed[0][1]))
    if fixed[-1][0] < 1:
        fixed.append((1.0, fixed[-1][1]))
    groups = []
    for p, decl in fixed:
        if groups and groups[-1][1] == decl:
            groups[-1][0].append(pct(p))
        else:
            groups.append(([pct(p)], decl))
    # 3点以上同じ宣言が続くときは両端だけ残す
    body = ""
    for sel, decl in groups:
        if len(sel) > 2:
            sel = [sel[0], sel[-1]]
        body += ",".join(sel) + "{" + decl + "}"
    return f"@keyframes {name}{{{body}}}"


def step_knots(values, on="opacity:1", off="opacity:0"):
    """章ごとの 0/1 の列から、切替部分だけ傾ける knots を作る"""
    knots = [(0.0, on if values[0] else off)]
    for i in range(N - 1):
        if values[i] != values[i + 1]:
            knots.append((boundary(i) - FADE, on if values[i] else off))
            knots.append((boundary(i) + FADE, on if values[i + 1] else off))
    knots.append((1.0, on if values[-1] else off))
    return knots


def level_knots(levels):
    """章ごとの濃さの列 → 切替部分だけ傾ける knots"""
    knots = [(0.0, f"opacity:{levels[0]:g}")]
    for i in range(N - 1):
        if levels[i] != levels[i + 1]:
            knots.append((boundary(i) - FADE, f"opacity:{levels[i]:g}"))
            knots.append((boundary(i) + FADE, f"opacity:{levels[i + 1]:g}"))
    knots.append((1.0, f"opacity:{levels[-1]:g}"))
    return knots


# ---------------------------------------------------------------- カメラ
def clamp(v, a, b):
    return max(a, min(b, v))


# 画面の想定。S は地図の箱の一辺（px）、W,H は画面。長さはすべて S を1とした割合。
#   wu,hu : カードやHUDを除いて地図を見せられる幅・高さ
#   sx,sy : 注目点を画面の中心からずらす量（+は右・下）
#   wr,hr : 画面の幅・高さ（S に対する割合）
LAYOUTS = {
    # スマホ縦持ち 390x780。カードは下半分（ボトムシート）
    "tall": dict(W=390, H=780, S=390, wu=1.0, hu=1.04, sx=0.0, sy=-0.27, wr=1.0, hr=2.0, zmin=1.0, zmax=6.0, fly_min=0.75),
    # PC 1440x900。S = min(幅, 高さ*1.25)。カードは左下、注目点は右上寄りに置く
    "wide": dict(W=1440, H=900, S=1125, wu=0.79, hu=0.62, sx=0.10, sy=0.01, wr=1.28, hr=0.8, zmin=0.55, zmax=4.5, fly_min=0.45),
}
EASE_IN, EASE_OUT = "cubic-bezier(.45,0,1,1)", "cubic-bezier(0,0,.55,1)"
EASE_IO = "cubic-bezier(.55,0,.2,1)"


def view_t(lay, z, cx, cy):
    """注目点 (cx,cy) を中心に z 倍で見るときの translate（S に対する割合）"""
    lim = max(0.0, 0.75 * z - 0.5 * lay["wr"])         # 150%の箱の外が見え過ぎない範囲
    tx = clamp(-z * (cx - 0.5), -lim, lim) + lay["sx"]
    ty = -z * (cy - 0.5) + lay["sy"]
    return tx, ty


def camera(bounds, lay):
    """章の表示範囲 → dict(z, cx, cy, tx, ty)。cx,cy は地図の箱の中の位置（0〜1）"""
    w, s, e, n = bounds
    bw, bh = (e - w) / LON_SPAN, (n - s) / LAT_SPAN
    cx, cy = ((w + e) / 2 - LON0) / LON_SPAN, (LAT_N - (s + n) / 2) / LAT_SPAN
    z = clamp(min(lay["wu"] / bw, lay["hu"] / bh) * 0.9, lay["zmin"], lay["zmax"])
    tx, ty = view_t(lay, z, cx, cy)
    return dict(z=z, cx=cx, cy=cy, tx=tx, ty=ty)


def fly_z(lay, a, b):
    """離れた2つの視点のあいだで、いったん引く倍率。引く必要がなければ None"""
    need_w = abs(a["cx"] - b["cx"]) + (lay["wu"] / a["z"] + lay["wu"] / b["z"]) / 2
    need_h = abs(a["cy"] - b["cy"]) + (lay["hu"] / a["z"] + lay["hu"] / b["z"]) / 2
    zm = 0.9 * min(lay["wu"] / need_w, lay["hu"] / need_h)
    zlow = min(a["z"], b["z"])
    zm = clamp(zm, lay["fly_min"], zlow)
    return zm if zm < 0.8 * zlow else None


def cam_decl(z, tx, ty, timing=None):
    d = f"--z:{z:.2f};translate:{tx * 100:.1f}% {ty * 100:.1f}%"
    return d + (f";animation-timing-function:{timing}" if timing else "")


def camera_keyframes(kind):
    """カメラの @keyframes と、章ごとのカメラ（重なり回避に使う）を返す"""
    lay = LAYOUTS[kind]
    cams = [camera(c["bounds"], lay) for c in CH]
    knots, flights = [], 0
    for i, cm in enumerate(cams):
        base = (cm["z"], cm["tx"], cm["ty"])
        knots.append((p_of(i) - HALF if i else 0.0, cam_decl(*base)))
        if i == N - 1:
            knots.append((p_of(i) + HALF, cam_decl(*base)))
            knots.append((1.0, cam_decl(*base)))
            break
        nxt = cams[i + 1]
        zm = fly_z(lay, cm, nxt)
        if zm is None:
            knots.append((p_of(i) + HALF, cam_decl(*base, timing=EASE_IO)))
        else:
            flights += 1
            knots.append((p_of(i) + HALF, cam_decl(*base, timing=EASE_IN)))
            mx, my = (cm["cx"] + nxt["cx"]) / 2, (cm["cy"] + nxt["cy"]) / 2
            tx, ty = view_t(lay, zm, mx, my)
            knots.append(((p_of(i) + HALF + p_of(i + 1) - HALF) / 2, cam_decl(zm, tx, ty, timing=EASE_OUT)))
    body = "".join(f"{pct(p)}{{{d}}}" for p, d in knots)
    return f"@keyframes x-cam-{kind}{{{body}}}", cams, flights


# ---------------------------------------------------------------- SVG のデータ URI
def data_uri(svg):
    enc = svg.replace("%", "%25").replace("<", "%3C").replace(">", "%3E").replace("#", "%23")
    assert "&" not in enc and '"' not in enc, "CSS に入れられない文字"
    return f'url("data:image/svg+xml,{enc}")'


def svg_wrap(inner, view="0 0 1000 1000"):
    return f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='{view}' preserveAspectRatio='none'>{inner}</svg>"


def dots_path(points, x0, y0):
    """点列 → 'M x y h0 m dx dy h0 …'（相対）。h0 に丸い線端で点を描く"""
    out, cx, cy = [], 0, 0
    for k, (x, y) in enumerate(points):
        xi, yi = round(x * PX - x0), round(y * PX - y0)
        out.append(("M" if k == 0 else "m") + (f"{xi} {yi}" if k == 0 else f"{xi - cx} {yi - cy}") + "h0")
        cx, cy = xi, yi
    return "".join(out).replace(" -", "-")


DOT_STYLE = {1: ("rgb(255,163,105)", 2.1, 0.80), 2: ("rgb(255,110,82)", 2.8, 0.86), 3: ("rgb(255,59,79)", 3.8, 0.92)}
SPECIAL = {"x3": ("rgb(255,214,89)", 3.6, 0.95), "x4": ("rgb(143,214,255)", 3.4, 0.85), "x5": ("rgb(255,235,190)", 6.0, 0.95)}


def layer_css(layer):
    """点の層 → (位置クラスの宣言, 背景画像)。層の外接矩形に合わせて要素を小さくする"""
    pts = [d["p"] for d in layer["dots"]]
    m = 8 / PX
    x0 = max(0.0, min(p[0] for p in pts) - m)
    y0 = max(0.0, min(p[1] for p in pts) - m)
    x1 = min(1.0, max(p[0] for p in pts) + m)
    y1 = min(1.0, max(p[1] for p in pts) + m)
    X0, Y0, W, H = round(x0 * PX), round(y0 * PX), round((x1 - x0) * PX), round((y1 - y0) * PX)
    inner = ""
    if layer["id"] in SPECIAL:
        col, w, op = SPECIAL[layer["id"]]
        inner = f"<path d='{dots_path(pts, X0, Y0)}' stroke='{col}' stroke-opacity='{op}' stroke-width='{w}' stroke-linecap='round' fill='none'/>"
    else:
        for kind in (1, 2, 3):
            sub = [d["p"] for d in layer["dots"] if d["kind"] == kind]
            if not sub:
                continue
            col, w, op = DOT_STYLE[kind]
            inner += f"<path d='{dots_path(sub, X0, Y0)}' stroke='{col}' stroke-opacity='{op}' stroke-width='{w}' stroke-linecap='round' fill='none'/>"
    place = f"left:{X0 / 10:g}%;top:{Y0 / 10:g}%;width:{W / 10:g}%;height:{H / 10:g}%"
    return place, data_uri(svg_wrap(inner, f"0 0 {W} {H}"))


# ---------------------------------------------------------------- 状態の関数
def level_after(i, kind="dot"):
    """層が出そろったあと、章 i で見せる濃さ"""
    f = CH[i]["flags"]
    if kind == "major":
        return 0.35 if f["quiet"] else 0.6
    if f["quiet"]:
        return 0.08
    if f["zones"] == "full":
        return 0.22
    return 0.8


def layer_knots(layer):
    ps, pe = prog(layer["from"]), prog(layer["to"])
    knots = [(0.0, "opacity:0"), (ps, "opacity:0"), (pe, "opacity:1")]
    kind = "major" if layer["id"] == "x3" else "dot"
    i0 = next((i for i in range(N - 1) if boundary(i) - FADE >= pe), N - 1)
    for i in range(i0, N - 1):
        cur = 1.0 if i == i0 else level_after(i, kind)
        nxt = level_after(i + 1, kind)
        knots.append((boundary(i) - FADE, f"opacity:{cur:g}"))
        knots.append((boundary(i) + FADE, f"opacity:{nxt:g}"))
    return knots


# ---------------------------------------------------------------- テキスト
def wiki_text(s):
    s = s.strip()
    for bad in ("--", "//", "**", "__", "^^", ",,", "@@", "{{", "[[", "]]", "||"):
        assert bad not in s, f"Wikidot の記法に当たる文字列 {bad!r}: {s}"
    assert not re.match(r"^[*#+>=|:\-~]", s), f"行頭が記法: {s}"
    return s


def source_links(basis):
    parts = []
    for key in basis:
        src = D["sources"][key]
        if src.get("url"):
            parts.append(f"[{src['url']} {src['label']}]")
        else:
            parts.append(src["label"])
    return "　".join(parts)


# ---------------------------------------------------------------- 地名の選択（重なり回避）
PLACE_STYLE = {1: ("gz", 12.5), 2: ("gy", 11), 3: ("gq", 10), 4: ("gq", 10), "pref": ("gp", 12)}
TIER_Z = {1: 0.0, 2: 1.5, 3: 2.6, 4: 3.6}
FIXED_FS = {"gn": 11, "gk": 11, "gc": 11, "ga": 11, "gl": 11, "gr": 11, "gm": 11, "gb": 11}
EVENT_OFF = {0: 0, 1: 13, 2: -13, 3: 26, 4: -26}


def text_w(name, fs, spacing=0.0):
    return sum((fs if ord(c) > 0x2E7F else fs * 0.58) + spacing for c in name)


def lonlat_p(lon, lat):
    return (lon - LON0) / LON_SPAN, (LAT_N - lat) / LAT_SPAN


def PLACE_ITEMS(prefs):
    """優先順の地名（県名ラベル・階層1 → 県名 → 階層2 → 3 → 4）。dict(name,p,tier,cls,fs)"""
    items = []
    for name, lon, lat, tier in PLACES:
        cls, fs = PLACE_STYLE[tier]
        items.append(dict(name=name, p=list(lonlat_p(lon, lat)), tier=tier, cls=cls, fs=fs, sp=0.0))
    for pr in prefs:
        cls, fs = PLACE_STYLE["pref"]
        items.append(dict(name=pr["name"], p=pr["p"], tier="pref", cls=cls, fs=fs, sp=fs * 0.2))
    order = {1: 0, "pref": 1, 2: 2, 3: 3, 4: 4}
    return sorted(items, key=lambda it: order[it["tier"]])        # 同じ階層の中は表の順


def fixed_obstacles(groups):
    """章ごとの、すでに出ている固定ラベル [(名前, x, y, 幅, 左向きか, 縦のずれ)]"""
    out = [[] for _ in range(N)]
    for key, (items, active) in groups.items():
        for k, it in enumerate(items):
            ev = key.startswith("ge")
            fs = 12 if ev else FIXED_FS.get(key, 11)
            off = EVENT_OFF[k % 5] if (ev and len(items) > 1) else 0
            left = it.get("side") == "left" and not ev
            for i in range(N):
                if active[i]:
                    out[i].append((it["name"], it["p"][0], it["p"][1], text_w(it["name"], fs), left, off))
    return out


def _project(lay, cam, x, y):
    return (lay["W"] / 2 + (cam["tx"] + cam["z"] * (x - 0.5)) * lay["S"],
            lay["H"] / 2 + (cam["ty"] + cam["z"] * (y - 0.5)) * lay["S"])


def _rect(sx, sy, w, left=False, off=0, pad=2):
    x0, x1 = (sx - 9 - w, sx + 4) if left else (sx - 4, sx + 9 + w)
    return (x0 - pad, sy - 7 + off - pad, x1 + pad, sy + 7 + off + pad)


def _hit(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _in_region(kind, lay, sx, sy):
    W, H = lay["W"], lay["H"]
    if kind == "tall":
        return -6 <= sx <= W + 6 and 100 <= sy <= 0.74 * H
    return -6 <= sx <= W + 6 and 100 <= sy <= H - 8 and not (sx < 480 and sy > H - 440)


def _cull(kind, cams, fixed, places):
    """各章で、倍率・視野・重なりを見て残す地名。(残る, 視野に入る) を章×地名で返す"""
    lay = LAYOUTS[kind]
    keep = [[False] * N for _ in places]
    seen = [[False] * N for _ in places]
    for i in range(N):
        cam = cams[i]
        taken, names = [], []
        for nm, x, y, w, left, off in fixed[i]:
            sx, sy = _project(lay, cam, x, y)
            taken.append(_rect(sx, sy, w, left, off))
            taken.append((sx - 5, sy - 5, sx + 5, sy + 5))
            names.append(nm)
        for idx, pl in enumerate(places):
            sx, sy = _project(lay, cam, *pl["p"])
            if not _in_region(kind, lay, sx, sy):
                continue
            seen[idx][i] = True
            if pl["tier"] == "pref":
                if cam["z"] >= 2.0:
                    continue
            elif cam["z"] < TIER_Z[pl["tier"]]:
                continue
            if any(pl["name"] in nm for nm in names):
                continue
            w = text_w(pl["name"], pl["fs"], pl["sp"])
            r = _rect(sx, sy, w, pad=1) if pl["cls"] != "gp" else (sx - 2, sy - 7, sx + w + 2, sy + 7)
            dot = (sx - 4, sy - 4, sx + 4, sy + 4)
            if any(_hit(r, t) or _hit(dot, t) for t in taken):
                continue
            taken.append(r)
            keep[idx][i] = True
    return keep, seen


def choose_places(cams_tall, cams_wide, fixed, prefs):
    places = PLACE_ITEMS(prefs)
    kt, st = _cull("tall", cams_tall, fixed, places)
    kw, sw = _cull("wide", cams_wide, fixed, places)
    vis = []
    for idx in range(len(places)):
        # 縦持ちの視野に入るものは縦持ちの判定に従う。縦持ちの視野の外にあるものは横長の判定で出す
        vis.append([kt[idx][i] or (kw[idx][i] and not st[idx][i]) for i in range(N)])
    stats = {
        "places": len(places),
        "per_chapter_tall": [sum(kt[idx][i] for idx in range(len(places))) for i in range(N)],
        "per_chapter_wide": [sum(kw[idx][i] for idx in range(len(places))) for i in range(N)],
        "unused": [pl["name"] for idx, pl in enumerate(places) if not any(vis[idx])],
    }
    return vis, stats


# ---------------------------------------------------------------- 本体
def build(geojson):
    base = basemap.build(geojson)
    css, wiki = [], []
    cam_tall, cams_tall, fly_tall = camera_keyframes("tall")
    cam_wide, cams_wide, fly_wide = camera_keyframes("wide")
    z_tall, z_wide = [c["z"] for c in cams_tall], [c["z"] for c in cams_wide]

    # ---- マーカー（ラベルつきの点）
    mk = D["markers"]

    def flag_chapters(fn):
        return [bool(fn(c, i)) for i, c in enumerate(CH)]

    # 固定のマーカー（章の内容に結びついたもの）。地名の重なり回避では「すでにある文字」として扱う
    groups = {
        "gn": (mk["nodes"], flag_chapters(lambda c, i: c["flags"]["nodes"])),
        "gk": (mk["capital"], flag_chapters(lambda c, i: i >= 17)),
        "gc": (mk["corp"], flag_chapters(lambda c, i: "corp" in c["flags"]["sites"])),
        "ga": (mk["auto"], flag_chapters(lambda c, i: "auto" in c["flags"]["sites"])),
        "gl": (mk["local"], flag_chapters(lambda c, i: "local" in c["flags"]["sites"])),
        "gr": (mk["rim"], flag_chapters(lambda c, i: c["flags"]["rim"] or "rim" in c["flags"]["sites"])),
        "gm": (mk["major"], flag_chapters(lambda c, i: c["flags"]["major"])),
        "gb": (D["zones"]["rubbleMarkers"], flag_chapters(lambda c, i: c["flags"]["rubble"])),
    }
    for i, c in enumerate(CH):
        if c["events"]:
            groups[f"ge{i}"] = (c["events"], [j == i for j in range(N)])

    fixed = fixed_obstacles(groups)                       # 章ごとの [(矩形の作り方に要る情報)]
    place_vis, place_stats = choose_places(cams_tall, cams_wide, fixed, mk["prefs"])
    for k, pl in enumerate(PLACE_ITEMS(mk["prefs"])):
        groups[f"pl{k}"] = ([pl], place_vis[k])

    pos_css, marker_html, vis_css, vis_names = [], [], [], {}
    mid = 0
    for key, (items, active) in groups.items():
        if not any(active):
            continue
        # 同じ表示パターンの群は keyframes を共有する
        pattern = "".join("1" if a else "0" for a in active)
        if pattern not in vis_names:
            vis_names[pattern] = f"x-v{len(vis_names)}"
            vis_css.append(keyframes(vis_names[pattern], step_knots(active)))
        group_cls = vis_names[pattern]
        for k, it in enumerate(items):
            mid += 1
            x, y = it["p"]
            pos_css.append(f".x-p{mid}{{left:{x * 100:.2f}%;top:{y * 100:.2f}%}}")
            side = " x-ml" if it.get("side") == "left" and not key.startswith("ge") else ""
            if key.startswith("ge") and len(items) > 1:
                side += f" x-o{k % 5}"
            gclass = it.get("cls") or ("ge" if key.startswith("ge") else key)
            marker_html.append(
                f"[[div class=\"x-m x-{gclass}{side} x-p{mid} {group_cls}\"]]\n{wiki_text(it['name'])}\n[[/div]]"
            )
    n_markers = mid

    # ---- 層（点）
    layer_rules, layer_html, layer_kf, layer_names = [], [], [], []
    for lay in D["layers"]:
        place, uri = layer_css(lay)
        cls = f"x-d-{lay['id']}"
        layer_rules.append(f".{cls}{{{place};background-image:{uri}}}")
        if lay["id"] == "x4":
            layer_kf.append(keyframes(f"x-k-{lay['id']}", step_knots([i == 1 for i in range(N)])))
        elif lay["id"] == "x5":
            layer_kf.append(keyframes(f"x-k-{lay['id']}", step_knots([CH[i]["flags"]["live"] for i in range(N)])))
        else:
            layer_kf.append(keyframes(f"x-k-{lay['id']}", layer_knots(lay)))
        layer_names.append((lay["id"], cls))
        if lay["id"] == "x5":
            layer_html.append(f"[[div class=\"x-d x-sg x-k-x5\"]]\n[[div class=\"x-d x-sp {cls}\"]]\n[[/div]]\n[[/div]]")
        else:
            layer_html.append(f"[[div class=\"x-d {cls} x-k-{lay['id']}\"]]\n[[/div]]")

    # ---- 融解域
    melt_knots = []
    for i, m in enumerate(D["melt"]):
        poly = ",".join(f"{x * 100:.1f}% {y * 100:.1f}%" for x, y in m["pts"])
        melt_knots.append((p_of(i), f"clip-path:polygon({poly})"))
    melt_kf = keyframes("x-k-melt", melt_knots)

    # ---- 区域線・瓦礫（SVG）
    def path_abs(pts, close=True):
        d = "M" + "L".join(f"{x * PX:.0f} {y * PX:.0f}" for x, y in pts)
        return d + ("z" if close else "")

    z = D["zones"]
    zone_ref = svg_wrap(f"<path d='{path_abs(z['circle'])}' fill='none' stroke='rgb(232,196,104)' stroke-opacity='.85' stroke-width='2.4' stroke-linejoin='round'/>")
    zone_full = svg_wrap(
        f"<path d='{path_abs(z['circle'])}' fill='rgb(150,90,200)' fill-opacity='.2'/>"
        f"<path d='{path_abs(z['outer'], False)}' fill='none' stroke='rgb(111,168,255)' stroke-width='3' stroke-dasharray='9 6'/>"
    )
    rubble_svg = svg_wrap(
        "".join(f"<path d='{path_abs(poly)}' fill='rgb(141,123,104)' fill-opacity='.5' stroke='rgb(216,199,172)' stroke-width='1.6' stroke-linejoin='round'/>" for poly in z["rubble"])
    )
    EXT = "0 0 3750 3750"
    base_svg = svg_wrap(
        f"<path d='{base['fill']}' fill='rgb(20,27,35)' stroke='rgb(59,74,90)' stroke-width='2.4' stroke-linejoin='round'/>"
        f"<path d='{base['border']}' fill='none' stroke='rgb(143,163,184)' stroke-opacity='.38' stroke-width='2' stroke-dasharray='10 7'/>",
        EXT,
    )
    net = json.loads((HERE / "net.json").read_text(encoding="utf-8"))
    net_svg = svg_wrap(
        f"<path d='{basemap.lines_path(net['rail'])}' fill='none' stroke='rgb(111,224,208)' stroke-opacity='.62' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/>"
        f"<path d='{basemap.lines_path(net['road'])}' fill='none' stroke='rgb(214,170,84)' stroke-opacity='.7' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/>",
        EXT,
    )
    net_levels = [0.35 if c["flags"]["quiet"] else 0.55 if c["flags"]["zones"] == "full" else 0.9 for c in CH]
    net_kf = keyframes("x-k-net", level_knots(net_levels))

    zones_flags = [c["flags"]["zones"] != "" for c in CH]
    zones_full = [c["flags"]["zones"] == "full" for c in CH]
    rubble_on = [c["flags"]["rubble"] for c in CH]
    zr_kf = keyframes("x-k-zr", step_knots(zones_flags))
    zf_kf = keyframes("x-k-zf", step_knots(zones_full))
    rb_kf = keyframes("x-k-rb", step_knots(rubble_on))

    # ---- HUD
    hud_kf = [keyframes(f"x-k-h{i}", step_knots([j == i for j in range(N)])) for i in range(N)]
    total = CH[-1]["count"]
    bar_kf = keyframes("x-k-pb", [(0.0, "scale:0 1"), (1.0, "scale:1 1")])
    cnt_kf = keyframes("x-k-cb", [(p_of(i), f"scale:{c['count'] / total:.4f} 1") for i, c in enumerate(CH)])
    wave_i = next(i for i, c in enumerate(CH) if c["flags"]["wave"])
    wave_kf = []
    for n, delay in enumerate((0.0, 0.3)):
        a = p_of(wave_i) + (-0.45 + delay) * U
        b = p_of(wave_i) + (0.55 + delay) * U
        wave_kf.append(keyframes(f"x-k-wv{n}", [(a - 0.001, "scale:0;opacity:0"), (a, "scale:.04;opacity:.9"), (b, "scale:1;opacity:0")]))

    # ================================================================ CSS
    cx, cy = D["zones"]["center"]
    animated_classes = (
        [f".x-k-{n}" for n, _ in layer_names]
        + [f".x-k-h{i}" for i in range(N)]
        + [".x-k-melt", ".x-k-zr", ".x-k-zf", ".x-k-rb", ".x-k-pb", ".x-k-cb", ".x-k-wv0", ".x-k-wv1", ".x-map", ".x-k-net"]
        + [f".{v}" for v in vis_names.values()]
    )

    css.append(CSS_STATIC)
    css.append("".join(pos_css))
    css.append(f".x-base{{background-image:{data_uri(base_svg)}}}.x-net{{background-image:{data_uri(net_svg)}}}")
    css.append(f".x-zr{{background-image:{data_uri(zone_ref)}}}.x-zf{{background-image:{data_uri(zone_full)}}}.x-rb{{background-image:{data_uri(rubble_svg)}}}")
    css.append(f".x-wv{{left:{cx * 100:.2f}%;top:{cy * 100:.2f}%}}")
    css.append("".join(layer_rules))
    css.append("@supports (animation-timeline:view()){")
    css.append(
        ",".join(animated_classes)
        + "{animation-duration:1ms;animation-timing-function:linear;animation-fill-mode:both;animation-timeline:--story;animation-range:contain 0% contain 100%}"
    )
    css.append(SUPPORTS_STATE)
    css.append("".join(f".x-k-{n}{{animation-name:x-k-{n}}}" for n, _ in layer_names))
    css.append("".join(f".x-k-h{i}{{animation-name:x-k-h{i}}}" for i in range(N)))
    css.append("".join(f".{v}{{animation-name:{v}}}" for v in vis_names.values()))
    css.append(".x-k-melt{animation-name:x-k-melt}.x-k-zr{animation-name:x-k-zr}.x-k-zf{animation-name:x-k-zf}.x-k-rb{animation-name:x-k-rb}.x-k-pb{animation-name:x-k-pb}.x-k-cb{animation-name:x-k-cb}.x-k-net{animation-name:x-k-net}")
    css.append("".join(layer_kf))
    css.append("".join(hud_kf) + melt_kf + net_kf + zr_kf + zf_kf + rb_kf + bar_kf + cnt_kf + "".join(vis_css))
    css.append("@media (prefers-reduced-motion:no-preference){")
    css.append(".x-map{animation-name:x-cam-tall}.x-k-wv0{animation-name:x-k-wv0}.x-k-wv1{animation-name:x-k-wv1}")
    css.append(cam_tall + "".join(wave_kf))
    css.append("@media (min-aspect-ratio:1/1){.x-map{animation-name:x-cam-wide}" + cam_wide + "}")
    css.append(".x-sp{animation:x-blink 3.4s ease-in-out infinite}")
    css.append("}")      # reduced-motion
    css.append("}")      # supports
    css_text = "".join(css)
    assert "&" not in css_text and "!important" not in css_text

    # ================================================================ Wikitext
    w = wiki
    w.append("[[module CSS]]\n" + css_text + "\n[[/module]]\n")
    w.append('[[div class="x-root"]]')
    w.append(INTRO)
    w.append('[[div class="x-story"]]')
    w.append('[[div class="x-stage"]]')
    w.append('[[div class="x-pb x-k-pb"]]\n[[/div]]')
    w.append('[[div class="x-map"]]')
    w.append('[[div class="x-ext"]]\n[[div class="x-base x-l"]]\n[[/div]]\n[[div class="x-net x-l x-k-net"]]\n[[/div]]\n[[/div]]')
    w.append('[[div class="x-zf x-l x-k-zf"]]\n[[/div]]')
    w.append('[[div class="x-meltw x-l"]]\n[[div class="x-melt x-k-melt"]]\n[[/div]]\n[[/div]]')
    w.append('[[div class="x-zr x-l x-k-zr"]]\n[[/div]]')
    w.append('[[div class="x-rb x-l x-k-rb"]]\n[[/div]]')
    w.extend(layer_html)
    w.append('[[div class="x-wv x-k-wv0"]]\n[[/div]]')
    w.append('[[div class="x-wv x-k-wv1"]]\n[[/div]]')
    w.extend(marker_html)
    w.append("[[/div]]")      # x-map
    # HUD
    w.append('[[div class="x-hud"]]')
    for i, c in enumerate(CH):
        part = wiki_text(c["part"]) if c["part"] else "プロローグ"
        w.append(
            f'[[div class="x-h x-k-h{i}"]]\n'
            f'[[div class="x-hl"]]\n[[div class="x-hp"]]\n{part}｜{wiki_text(c["area"])}\n[[/div]]\n[[div class="x-ht"]]\n{wiki_text(c["clock"])}\n[[/div]]\n[[/div]]\n'
            f'[[div class="x-hr"]]\n[[div class="x-hn"]]\n{c["countText"]}件\n[[/div]]\n[[div class="x-hc"]]\n崩壊事象（累計・模式）\n[[/div]]\n[[/div]]\n'
            f'[[div class="x-hs"]]\n直近 {wiki_text(c["rate"])}｜観測網 {wiki_text(c["status"])}\n[[/div]]\n'
            f"[[/div]]"
        )
    w.append('[[div class="x-cbw"]]\n[[div class="x-cb x-k-cb"]]\n[[/div]]\n[[/div]]')
    w.append("[[/div]]")      # x-hud
    w.append("[[/div]]")      # x-stage
    # 章
    for i, c in enumerate(CH):
        w.append(f'[[div class="x-ch"]]\n[[div class="x-card{" x-hero" if c["hero"] else ""}"]]')
        w.append(f'[[div class="x-cm"]]\n{wiki_text(c["part"] or "プロローグ")}｜{wiki_text(c["clock"])}｜{wiki_text(c["area"])}\n[[/div]]')
        w.append(f'[[div class="x-ct"]]\n**{wiki_text(c["title"])}**\n[[/div]]')
        if c["sub"]:
            w.append(f'[[div class="x-cs"]]\n{wiki_text(c["sub"])}\n[[/div]]')
        if c["headline"]:
            w.append(f'[[div class="x-cq"]]\n{wiki_text(c["headline"])}\n[[/div]]')
        w.append(f'[[div class="x-cp"]]\n{wiki_text(c["body"])}\n[[/div]]')
        if c["hint"]:
            w.append(f'[[div class="x-chint"]]\n{wiki_text(c["hint"])}\n[[/div]]')
        w.append(
            f'[[div class="x-cx"]]\n累計 約{c["countText"]}件｜直近 {wiki_text(c["rate"])}｜観測網 {wiki_text(c["status"])}　根拠：{source_links(c["basis"])}\n[[/div]]'
        )
        w.append("[[/div]]\n[[/div]]")
    w.append("[[/div]]")      # x-story
    w.append(OUTRO)
    w.append("[[/div]]")      # x-root
    source = "\n".join(w) + "\n"

    # ---- 検査
    opens = len(re.findall(r"\[\[div(?=[\s\]])", source))
    closes = source.count("[[/div]]")
    assert opens == closes, f"div の開閉が合わない {opens} != {closes}"
    assert source.count("[[collapsible") == 0 and source.count("[[tab") == 0
    stats = {
        "source_bytes": len(source.encode()), "css_bytes": len(css_text.encode()), "divs": opens,
        "markers": n_markers, "layers": len(D["layers"]), "dots": D["totals"]["kept"],
        "base_bytes": len(data_uri(base_svg)), "z_tall": [round(v, 2) for v in z_tall], "z_wide": [round(v, 2) for v in z_wide],
        "flights": {"tall": fly_tall, "wide": fly_wide}, "places": place_stats,
    }
    return source, css_text, stats


# ================================================================ 固定のCSS・文面
CSS_STATIC = r"""
@property --z{syntax:"<number>";inherits:true;initial-value:1}
.x-root{--x-top:0px;--x-sea:#070a0f;--x-ink:#e4eaf0;--x-mut:#8d9aa8;--x-line:#2a3542;--x-red:#ff4a5c;--x-org:#ff9a62;--x-gold:#e8c468;--x-cy:#6fe0d0;--x-panel:rgba(11,15,20,.9);
 font-family:"Hiragino Kaku Gothic ProN","Yu Gothic UI","Yu Gothic","Noto Sans JP","Meiryo",sans-serif;color:var(--x-ink);line-height:1.7;margin:0 0 2em}
.x-root p{margin:0;padding:0}
.x-root a{color:#8fd6ff}
.x-intro,.x-outro{background:#0b0f14;border:1px solid var(--x-line);padding:1em 1.1em;font-size:.9em;max-width:46rem;margin:1em auto;box-sizing:border-box}
.x-intro .x-it{font-size:1.5em;line-height:1.3;margin:0 0 .3em}
.x-lg{margin:.7em 0;font-size:.85em;color:var(--x-mut)}
.x-lg span{display:inline-block;margin-right:1.1em}
.x-lg span:before{content:"";display:inline-block;width:.7em;height:.7em;border-radius:50%;margin-right:.4em;vertical-align:-.05em;background:var(--c)}
.x-c1{--c:#ff3b4f}.x-c2{--c:#ffa369}.x-c3{--c:#ffd659}.x-c4{--c:#8fd6ff}.x-c5{--c:rgba(190,40,110,.8)}.x-c6{--c:#e8c468}.x-c7{--c:#6fe0d0}.x-c8{--c:#d6aa54}
.x-note{color:var(--x-mut);font-size:.85em}
.x-story{position:relative;view-timeline:--story block;background:var(--x-sea)}
.x-stage{position:sticky;top:var(--x-top);height:100vh;height:100svh;overflow:hidden;overflow:clip;background:var(--x-sea);z-index:0}
.x-stage:after{content:"";position:absolute;left:0;right:0;top:0;bottom:0;z-index:4;pointer-events:none;background:linear-gradient(#070a0f 0,rgba(7,10,15,0) 15%,rgba(7,10,15,0) 60%,#070a0f 95%)}
.x-stage+.x-ch{margin-top:-100vh;margin-top:-100svh}
.x-map{position:absolute;left:50%;top:50%;width:100%;aspect-ratio:1/1;margin:-50% 0 0 -50%;transform-origin:50% 50%;scale:var(--z)}
.x-map{width:min(100%,125vh);margin:calc(min(100%,125vh) / -2) 0 0 calc(min(100%,125vh) / -2)}
.x-map{width:min(100%,125svh);margin:calc(min(100%,125svh) / -2) 0 0 calc(min(100%,125svh) / -2)}
.x-ext{position:absolute;left:-25%;top:-25%;width:150%;height:150%;pointer-events:none;-webkit-mask-image:linear-gradient(to right,transparent,#000 10%,#000 90%,transparent),linear-gradient(transparent,#000 10%,#000 90%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(to right,transparent,#000 10%,#000 90%,transparent),linear-gradient(transparent,#000 10%,#000 90%,transparent);mask-composite:intersect}
.x-net{opacity:.7}
#page-content .x-ext{max-width:none}  /* Sigma-9 の #page-content div{max-width:100%} に勝つ */
.x-l,.x-d{position:absolute;left:0;top:0;width:100%;height:100%;background-repeat:no-repeat;background-size:100% 100%;pointer-events:none}
.x-d{opacity:.7}
.x-d-x4,.x-sg{display:none}
.x-meltw{filter:drop-shadow(0 0 3px rgba(255,90,160,.95))}
.x-melt{position:absolute;left:0;top:0;width:100%;height:100%;background:rgba(190,40,110,.34);clip-path:polygon(50% 50%,50% 50%,50% 50%);opacity:0}
.x-zr{opacity:.6}.x-zf{opacity:0}.x-rb{opacity:0}
.x-wv{position:absolute;width:56%;height:56%;margin:-28% 0 0 -28%;border:2px solid rgba(217,179,255,.8);border-radius:50%;box-sizing:border-box;scale:0;opacity:0;pointer-events:none}
.x-m{position:absolute;font-size:11px;line-height:1.2;white-space:nowrap;padding:0 0 0 8px;margin:-6px 0 0 0;transform-origin:0 50%;scale:calc(1 / var(--z));color:#d6dee6;text-shadow:0 0 3px #000,0 0 3px #000,0 0 6px #000;pointer-events:none;opacity:0}
.x-m:before{content:"";position:absolute;left:-3px;top:50%;margin-top:-3px;width:6px;height:6px;border-radius:50%;background:var(--mc,#fff)}
.x-ml{padding:0 8px 0 0;transform-origin:100% 50%;translate:-100% 0}
.x-ml:before{left:auto;right:-3px}
.x-gp{font-size:10px;letter-spacing:.2em;color:#8d9aa8;padding:0}.x-gp:before{display:none}
.x-gp,.x-gz{opacity:1}
.x-gz{--mc:#e4eaf0;color:#eef3f7;font-size:12.5px;font-weight:bold}
.x-gy{--mc:#9fb0c0;color:#b9c6d2}.x-gq{--mc:#5e6b78;font-size:10px;color:#9aa7b4}
.x-gn{--mc:#6fe0d0;color:#6fe0d0}.x-gn:before{border-radius:0;rotate:45deg;background:none;border:1px solid #6fe0d0}
.x-gk{--mc:#fff;color:#fff;font-weight:bold}.x-gk:before{box-shadow:0 0 0 2px #ff4a5c}
.x-gc{--mc:#e8c468;color:#e8c468}.x-gc:before{border-radius:1px}
.x-ga{--mc:#6fe0d0;color:#6fe0d0}.x-gl{--mc:#b9a98a;color:#b9a98a}
.x-gr{--mc:#fff;color:#fff}.x-gm{--mc:#ffd659;color:#ffd659}
.x-gb{--mc:#8d7b68;color:#e3d3b8}.x-gb:before{border:1px solid #d8c7ac}
.x-o1 p{position:relative;top:13px}.x-o2 p{position:relative;top:-13px}.x-o3 p{position:relative;top:26px}.x-o4 p{position:relative;top:-26px}
.x-ge{--mc:#fff;color:#fff;font-size:12px;font-weight:bold}.x-ge:before{box-shadow:0 0 0 2px #ff4a5c}
.x-hud{position:absolute;left:0;right:0;top:0;z-index:5;height:92px;pointer-events:none}
.x-h{position:absolute;left:0;right:0;top:0;height:92px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:10px 14px 0;box-sizing:border-box;opacity:0}
.x-hl{flex:1 1 auto;min-width:0}.x-hr{flex:none;text-align:right}
.x-hp{font-size:11px;color:var(--x-mut);letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.x-ht{font-size:17px;font-weight:bold;line-height:1.3;white-space:nowrap;font-variant-numeric:tabular-nums}
.x-hn{font-size:20px;font-weight:bold;line-height:1.2;color:#ff8a70;font-variant-numeric:tabular-nums;white-space:nowrap}
.x-hc{font-size:10px;color:var(--x-mut)}
.x-hs{position:absolute;left:14px;right:14px;top:58px;font-size:10.5px;color:#b9c6d2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.x-cbw{display:none;position:absolute;left:14px;right:14px;top:80px;height:3px;background:rgba(255,255,255,.12)}
.x-cb{height:100%;background:#ff6e52;transform-origin:0 50%;scale:1 1}
.x-pb{position:absolute;left:0;right:0;top:0;height:3px;z-index:6;background:#e8c468;transform-origin:0 50%;scale:0 1}
.x-ch{position:relative;height:100vh;height:100svh;z-index:2;pointer-events:none}
.x-card{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;padding:14px 16px 16px;background:var(--x-panel);border-top:2px solid #a8281f;pointer-events:auto}
.x-cm{font-size:11px;color:var(--x-mut);letter-spacing:.04em}
.x-ct{font-size:21px;line-height:1.35;margin:2px 0 4px;font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif}
.x-cs{font-size:13px;color:var(--x-gold);margin-bottom:4px}
.x-cq{font-size:13px;border-left:3px solid var(--x-org);padding-left:.6em;margin:.3em 0 .5em;color:#ffd2b8}
.x-cp{font-size:13px;line-height:1.75}
.x-chint{font-size:12px;color:var(--x-gold);margin-top:6px}
.x-cx{font-size:10.5px;color:var(--x-mut);margin-top:8px;padding-top:6px;border-top:1px solid var(--x-line)}
.x-hero .x-ct{font-size:30px}
@keyframes x-blink{0%,100%{opacity:.15}45%,60%{opacity:1}}
#content-wrap{max-width:none;margin:0 auto}
#content-wrap #main-content{margin:0;padding:0;max-width:none}
#content-wrap #page-title{margin:.6em 0 .5em;padding:0 .8em}
@media (min-width:768px){
#content-wrap #side-bar{position:fixed;top:0;left:0;bottom:0;height:100%;width:17em;box-sizing:border-box;padding:1em;overflow-y:auto;z-index:50;background:#fff;border-right:1px solid #ccc;box-shadow:0 0 14px rgba(0,0,0,.35);transform:translateX(calc(-100% + 14px));transition:transform .25s ease-in-out}
#content-wrap #side-bar:hover,#content-wrap #side-bar:focus-within{transform:none}
}
@media (min-aspect-ratio:1/1){
.x-stage:after{background:linear-gradient(#070a0f 0,rgba(7,10,15,0) 9%,rgba(7,10,15,0) 92%,#070a0f 100%)}
.x-card{right:auto;left:16px;bottom:16px;width:min(28rem,42%);border:1px solid var(--x-line);border-top:2px solid #a8281f}
.x-hud{right:auto;width:min(34rem,50%)}
.x-hero .x-ct{font-size:26px}
}
@media (max-width:760px){.x-intro,.x-outro{margin:1em .6em}.x-ct{font-size:19px}.x-hero .x-ct{font-size:26px}.x-cp{font-size:12.5px}.x-card{padding:12px 14px 14px}.x-ht{font-size:15px}.x-hn{font-size:18px}}
"""

# @supports 内で、スクロール連動の初期状態（見えない）に切り替える
SUPPORTS_STATE = r"""
.x-d{opacity:0}.x-d-x4{display:block}.x-sg{display:block}.x-sp{opacity:.6}
.x-m,.x-gp,.x-gz{opacity:0}
.x-cbw{display:block}.x-h{opacity:0}.x-zf,.x-rb{opacity:0}.x-zr{opacity:0}.x-melt{opacity:1}
"""

INTRO = """[[div class="x-intro"]]
[[div class="x-it"]]
**東京事変　災害拡散の記録（2015〜2043）**
[[/div]]
[[div class="x-note"]]
このページは、東京事変の災害過程を、スクロールに合わせて動く地図で見るための補助資料です。点の数・位置・一部の時刻は見せ方のための模式値（仮案）で、設定の確定値ではありません。
[[/div]]
[[div class="x-lg"]]
[[span class="x-c1"]]激甚な崩壊[[/span]] [[span class="x-c2"]]小規模な崩壊[[/span]] [[span class="x-c3"]]関東外の単発災害[[/span]] [[span class="x-c4"]]2015年の軽微な異常[[/span]] [[span class="x-c5"]]融解域[[/span]] [[span class="x-c6"]]圏央道（トーキョー・サークル）[[/span]] [[span class="x-c7"]]幹線鉄道[[/span]] [[span class="x-c8"]]高速道路・主要国道[[/span]]
[[/div]]
[[div class="x-note"]]
下へスクロールすると、2015年から2043年12月の終息まで、25の画面を順にたどれます。
[[/div]]
[[/div]]"""

OUTRO = """[[div class="x-outro"]]
[[div class="x-note"]]
出典：[https://scp-jp.wikidot.com/tokyo-incidents 東京事変（Ryu JP）]、[https://pseudo-scp-jp.wikidot.com/1998-tokyo-jihen-alternative 東京事変・オルタナティヴ]、[https://pseudo-scp-jp.wikidot.com/1998-tokyo-circle トーキョー・サークル]、[https://pseudo-scp-jp.wikidot.com/msr:headcanon-about-tokjo MSR: headcanon about Tokjo]ほか。
[[/div]]
[[div class="x-note"]]
海岸線・都県界は地球地図日本（国土地理院）を簡略化。幹線鉄道と高速道路・主要国道の線は Natural Earth（パブリックドメイン）を簡略化した概略で、路線名は付けていません。圏央道と余災域の外周は手入力の概略線です。
[[/div]]
[[/div]]"""


if __name__ == "__main__":
    geojson = sys.argv[1]
    source, css_text, stats = build(geojson)
    (OUT_DIR / "tokyo-incident-map.wikidot.txt").write_text(source, encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False, indent=1))

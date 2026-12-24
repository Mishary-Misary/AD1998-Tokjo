"""SVG の書き出し（パスの文字列、層、スタイル、文書）。

CSS の background に data URI として入れられる形（既存の `svg/layers/` と同じ決まり）にそろえる：
属性は単quote、色は rgb()、`&` `"` `#` を使わない。層ごとのファイルは1行。
"""
from __future__ import annotations

from dataclasses import dataclass
from xml.sax.saxutils import escape

import numpy as np

NOMINAL_PX = 2400          # スタイルの「px」は、窓の幅をこの px で描いたときの大きさ


def fmt(v, nd):
    s = f"{float(v):.{nd}f}"
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def _prep(pts, nd):
    p = np.round(np.asarray(pts, dtype=float), nd)
    keep = np.ones(len(p), dtype=bool)
    keep[1:] = np.any(p[1:] != p[:-1], axis=1)
    return p[keep]


def _rel(p, nd):
    d = np.round(np.diff(p, axis=0), nd)
    return "l" + " ".join(f"{fmt(a, nd)} {fmt(b, nd)}" for a, b in d).replace(" -", "-")


def lines_d(lines, nd):
    """開いた折れ線の列 → path の d（先頭は絶対座標、以降は相対座標）"""
    out = []
    for ln in lines:
        p = _prep(ln, nd)
        if len(p) < 2:
            continue
        out.append(f"M{fmt(p[0, 0], nd)} {fmt(p[0, 1], nd)}" + _rel(p, nd))
    return "".join(out)


def rings_d(rings, nd):
    """閉じた輪の列 → path の d。塗りは fill-rule:evenodd 前提（穴は輪として足す）"""
    out = []
    for r in rings:
        p = _prep(r, nd)
        if len(p) < 4:
            continue
        if np.all(p[0] == p[-1]):
            p = p[:-1]
        if len(p) < 3:
            continue
        out.append(f"M{fmt(p[0, 0], nd)} {fmt(p[0, 1], nd)}" + _rel(p, nd) + "z")
    return "".join(out)


@dataclass
class Layer:
    id: str
    label: str
    body: str
    hidden: bool = False


# 層ごとのスタイル。幅や大きさは「px」（窓の幅を NOMINAL_PX で描いたときの大きさ）で書き、s（1pxあたりの座標）を掛ける。
def style_rules(s):
    n = lambda v: fmt(v * s, 3)
    f = lambda a, b: f"{n(a)} {n(b)}"
    return {
        "sea": "[id=sea] rect{fill:rgb(7,10,15)}",
        "land": "[id=land] path{fill:rgb(20,27,35);fill-rule:evenodd;stroke:none}",
        "coast": f"[id=coast] path{{fill:none;stroke:rgb(59,74,90);stroke-width:{n(.8)};stroke-linejoin:round}}",
        "border-muni": (f"[id=border-muni] path{{fill:none;stroke:rgb(90,108,126);stroke-opacity:.5;stroke-width:{n(.45)};"
                        f"stroke-linejoin:round}}"),
        "border-pref": (f"[id=border-pref] path{{fill:none;stroke:rgb(143,163,184);stroke-opacity:.55;stroke-width:{n(.75)};"
                        f"stroke-dasharray:{f(3.3, 2.3)}}}"),
        "rail": (f"[id=rail] path{{fill:none;stroke-linecap:round;stroke-linejoin:round}}"
                 f"[id=rail] .c1{{stroke:rgb(111,224,208);stroke-opacity:.62;stroke-width:{n(.6)}}}"
                 f"[id=rail] .c2{{stroke:rgb(79,127,140);stroke-opacity:.6;stroke-width:{n(.4)}}}"),
        "road": (f"[id=road] path{{fill:none;stroke-linecap:round;stroke-linejoin:round}}"
                 f"[id=road] .c1{{stroke:rgb(214,170,84);stroke-opacity:.75;stroke-width:{n(.85)}}}"
                 f"[id=road] .c2{{stroke:rgb(150,128,84);stroke-opacity:.7;stroke-width:{n(.6)}}}"
                 f"[id=road] .c3{{stroke:rgb(85,96,109);stroke-opacity:.8;stroke-width:{n(.45)}}}"
                 f"[id=road] .c4{{stroke:rgb(43,52,63);stroke-opacity:.9;stroke-width:{n(.3)}}}"),
        "text": ("text{font-family:'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif;stroke:rgb(7,10,15);"
                 f"stroke-width:{n(1.6)};paint-order:stroke;stroke-linejoin:round}}"),
        "prefs": f".pref{{font-size:{n(11.3)};letter-spacing:{n(2.3)};fill:rgb(94,107,120);stroke:none}}",
        "places-1": f".pl1{{font-size:{n(12.7)};font-weight:bold;fill:rgb(238,243,247)}}.pl1-dot{{fill:rgb(255,255,255)}}",
        "places-2": f".pl2{{font-size:{n(10)};fill:rgb(185,198,210)}}.pl2-dot{{fill:rgb(159,176,192)}}",
        "places-3": f".pl3{{font-size:{n(8)};fill:rgb(154,167,180)}}.pl3-dot{{fill:rgb(94,107,120)}}",
        "places-4": f".pl4{{font-size:{n(6.7)};fill:rgb(154,167,180)}}.pl4-dot{{fill:rgb(94,107,120)}}",
    }


def place_label(name, x, y, cls, s, nd=1):
    return (f"<circle class='{cls}-dot' cx='{fmt(x, nd)}' cy='{fmt(y, nd)}' r='{fmt(2.3 * s, 3)}'/>"
            f"<text class='{cls}' x='{fmt(x + 4.7 * s, nd)}' y='{fmt(y + 3.3 * s, nd)}'>{escape(name)}</text>")


def pref_label(name, x, y, nd=1):
    return f"<text class='pref' x='{fmt(x, nd)}' y='{fmt(y, nd)}'>{escape(name)}</text>"


def _style_for(layer_ids, rules):
    keys = []
    for lid in layer_ids:
        keys.append(lid)
        if lid == "prefs" or lid.startswith("places-"):
            keys.append("text")
    seen, out = set(), []
    for k in keys:
        if k in rules and k not in seen:
            seen.add(k)
            out.append(rules[k])
    return "".join(out)


def _root(vb, width_px, meta):
    x0, y0, w, h = vb
    height_px = round(width_px * h / w)
    attrs = " ".join(f"data-{k}='{escape(str(v))}'" for k, v in meta.items())
    return (f"<svg xmlns='http://www.w3.org/2000/svg' xmlns:inkscape='http://www.inkscape.org/namespaces/inkscape' "
            f"viewBox='{fmt(x0, 3)} {fmt(y0, 3)} {fmt(w, 3)} {fmt(h, 3)}' width='{width_px}' height='{height_px}' {attrs}>")


def _group(layer):
    shown = " display='none'" if layer.hidden else ""
    return f"<g id='{layer.id}' inkscape:groupmode='layer' inkscape:label='{escape(layer.label)}'{shown}>"


def combined_svg(vb, width_px, layers, rules, title, desc, meta):
    parts = [_root(vb, width_px, meta), f"<title>{escape(title)}</title>", f"<desc>{escape(desc)}</desc>",
             "<style>" + _style_for([l.id for l in layers], rules) + "</style>"]
    for l in layers:
        parts.append(_group(l) + "\n" + l.body + "\n</g>")
    parts.append("</svg>")
    return "\n".join(parts) + "\n"


def layer_svg(vb, width_px, layer, rules, meta):
    """層1枚だけの SVG。1行。非表示の層も、見える状態で書く（使う層を選んで重ねる前提）。"""
    shown = Layer(layer.id, layer.label, layer.body, hidden=False)
    return (_root(vb, width_px, meta) + "<style>" + _style_for([layer.id], rules) + "</style>"
            + _group(shown) + layer.body.replace("\n", "") + "</g></svg>\n")

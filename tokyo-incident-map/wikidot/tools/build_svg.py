"""地図単体を、レイヤー分けした1枚の SVG として出す。

Wikidot 版は背景を画像として埋めるので、線の太さや層の表示を後から変えられない。
こちらは層ごとにグループ（id つき）に分け、線の太さは先頭の <style> の数字だけで変えられる。
Inkscape / Illustrator ではグループがそのままレイヤーとして出る（Inkscape は表示の切替もできる）。

使い方: python3 -I wikidot/tools/build_svg.py <japan.geojson> [出力先] [--show 層,層…] [--hide 層,層…] [--split 出力フォルダ]
既定の出力先: tokyo-incident-map/svg/tokyo-incident-map.svg
--split を付けると、層ごとに別のSVG（同じ viewBox。重ねられる）も書く。CSS の background に使う素材用。

CSS の background-image（data URI）にそのまま入れられるように、属性は単quote、色は rgb()、`&` `"` `#` を使わない。
層の id: sea land coast border rail road zone-fill zone-outer zone-ring rubble melt
         dots（d0a…d9, x3, x4, x5 を含む）markers events places-1 places-2 places-3 places-4 prefs
座標: 0〜3750 の正方形。物語の地図（経度136.9〜141.7）は 625〜3125 に入り、その四方25%が背景の余白。
"""
import argparse
import json
import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import basemap  # noqa: E402
from places import PLACES, PLACES_FAR  # noqa: E402

D = json.loads((HERE / "data.json").read_text(encoding="utf-8"))
NET = json.loads((HERE / "net_wide.json").read_text(encoding="utf-8"))
MARGIN = 1.0                                      # ストーリーの地図の四方に足す幅（地図の幅・高さに対する割合）
basemap.set_frame(MARGIN)
SPAN = 2500.0                                     # 物語の地図 0〜1 → OFF〜OFF+2500
OFF = SPAN * MARGIN
SIZE = basemap.SIZE                               # 7500
HIDDEN_BY_DEFAULT = {"melt", "events", "places-3", "places-4"}


def lonlat_p(lon, lat):
    s = basemap.STORY
    return (lon - s["west"]) / (s["east"] - s["west"]), (s["north"] - lat) / (s["north"] - s["south"])


def xy(p):
    return OFF + p[0] * SPAN, OFF + p[1] * SPAN


def fmt(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def poly_d(pts, close=True):
    d = "M" + "L".join(f"{fmt(x)} {fmt(y)}" for x, y in map(xy, pts))
    return d + ("z" if close else "")


def dots_d(points):
    out, cx, cy = [], 0.0, 0.0
    for k, p in enumerate(points):
        x, y = (round(v, 1) for v in xy(p))
        out.append(f"M{fmt(x)} {fmt(y)}h.1" if k == 0 else f"m{fmt(x - cx)} {fmt(y - cy)}h.1")
        cx, cy = x + 0.1, y
    return "".join(out).replace(" -", "-")


def label(name, x, y, cls, left=False, dy=0):
    anchor = " text-anchor='end'" if left else ""
    dx = -14 if left else 14
    return (f"<circle class='{cls}-dot' cx='{fmt(x)}' cy='{fmt(y)}' r='7'/>"
            f"<text class='{cls}' x='{fmt(x + dx)}' y='{fmt(y + 10 + dy)}'{anchor}>{escape(name)}</text>")


def layer(lid, label_ja, body, hidden=False):
    shown = " display='none'" if hidden else ""
    return f"<g id='{lid}' inkscape:groupmode='layer' inkscape:label='{label_ja}'{shown}>\n{body}\n</g>"


def build(geojson, hide, show):
    base = basemap.build(geojson)
    hidden = (HIDDEN_BY_DEFAULT | set(hide)) - set(show)
    L = []
    L.append(layer("sea", "海", f"<rect width='{SIZE}' height='{SIZE}'/>", "sea" in hidden))
    L.append(layer("land", "陸", f"<path d='{base['fill']}'/>", "land" in hidden))
    L.append(layer("coast", "海岸線", f"<path d='{base['fill']}'/>", "coast" in hidden))
    L.append(layer("border", "都県界", f"<path d='{base['border']}'/>", "border" in hidden))
    L.append(layer("rail", "幹線鉄道", f"<path d='{basemap.lines_path(NET['rail'])}'/>", "rail" in hidden))
    L.append(layer("road", "高速道路・主要国道", f"<path d='{basemap.lines_path(NET['road'])}'/>", "road" in hidden))

    z = D["zones"]
    L.append(layer("zone-fill", "余災域（面）", f"<path d='{poly_d(z['circle'])}'/>", "zone-fill" in hidden))
    L.append(layer("zone-outer", "余災域の外周", f"<path d='{poly_d(z['outer'], False)}'/>", "zone-outer" in hidden))
    L.append(layer("zone-ring", "圏央道（トーキョー・サークル）", f"<path d='{poly_d(z['circle'])}'/>", "zone-ring" in hidden))
    L.append(layer("rubble", "瓦礫の山", "".join(f"<path d='{poly_d(p)}'/>" for p in z["rubble"]), "rubble" in hidden))

    peak = max(D["melt"], key=lambda m: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(m["pts"], m["pts"][1:] + m["pts"][:1]))))
    L.append(layer("melt", "融解域（最大の章）", f"<path d='{poly_d(peak['pts'])}'/>", "melt" in hidden))

    groups, n_dots = [], 0
    for lay in D["layers"]:
        lid = lay["id"]
        if lid in ("x3", "x4", "x5"):
            pts = [d["p"] for d in lay["dots"]]
            groups.append(f'<g id="dots-{lid}" class="dots-{lid}"><path d="{dots_d(pts)}"/></g>')
            n_dots += len(pts)
        else:
            parts = []
            for kind in (1, 2, 3):
                pts = [d["p"] for d in lay["dots"] if d["kind"] == kind]
                if pts:
                    parts.append(f'<path class="dots-k{kind}" d="{dots_d(pts)}"/>')
                    n_dots += len(pts)
            groups.append(f'<g id="dots-{lid}">{"".join(parts)}</g>')
    L.append(layer("dots", f"崩壊事象の点（{n_dots}点、時間帯ごと）", "\n".join(groups), "dots" in hidden))

    mk = D["markers"]
    fixed = [("nodes", mk["nodes"]), ("capital", mk["capital"]), ("corp", mk["corp"]), ("auto", mk["auto"]),
             ("local", mk["local"]), ("rim", mk["rim"]), ("major", mk["major"]), ("rubble", z["rubbleMarkers"])]
    body = []
    for name, items in fixed:
        body.append(f'<g id="markers-{name}">' + "".join(
            label(it["name"], *xy(it["p"]), "mk", left=it.get("side") == "left") for it in items) + "</g>")
    L.append(layer("markers", "地点ラベル", "\n".join(body), "markers" in hidden))

    ev = []
    for i, c in enumerate(D["chapters"]):
        if c["events"]:
            ev.append(f'<g id="events-ch{i}">' + "".join(
                label(e["name"], *xy(e["p"]), "ev", dy=[0, 13, -13, 26, -26][k % 5] * 2.5 if len(c["events"]) > 1 else 0)
                for k, e in enumerate(c["events"])) + "</g>")
    L.append(layer("events", "章ごとの出来事ラベル", "\n".join(ev), "events" in hidden))

    for tier in (1, 2, 3, 4):
        allp = {n: (n, lo, la, t) for n, lo, la, t in PLACES + PLACES_FAR}.values()
        items = [(n, xy(lonlat_p(lo, la)), t) for n, lo, la, t in allp if t == tier]
        L.append(layer(f"places-{tier}", f"地名 階層{tier}", "".join(
            label(n, *p, f"pl{tier}") for n, p, _ in items), f"places-{tier}" in hidden))
    L.append(layer("prefs", "県名", "".join(
        f'<text class="pref" x="{fmt(xy(p["p"])[0])}" y="{fmt(xy(p["p"])[1] + 10)}">{escape(p["name"])}</text>' for p in mk["prefs"]),
        "prefs" in hidden))
    return "\n".join(L), n_dots


STYLE = """<style><![CDATA[
/* 線の太さ・色・文字の大きさはここだけで変えられる。単位は座標（全体は3750四方）。
   層を消すときは、<g id="…"> に display="none" を付ける（Inkscape ならレイヤーの目のアイコン）。 */
#sea rect{fill:#070a0f}
#land path{fill:#141b23;stroke:none}
#coast path{fill:none;stroke:#3b4a5a;stroke-width:2.4;stroke-linejoin:round}
#border path{fill:none;stroke:#8fa3b8;stroke-opacity:.38;stroke-width:2;stroke-dasharray:10 7}
#rail path{fill:none;stroke:#6fe0d0;stroke-opacity:.62;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
#road path{fill:none;stroke:#d6aa54;stroke-opacity:.7;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
#zone-fill path{fill:#965ac8;fill-opacity:.2;stroke:none}
#zone-outer path{fill:none;stroke:#6fa8ff;stroke-width:7.5;stroke-dasharray:22 15}
#zone-ring path{fill:none;stroke:#e8c468;stroke-opacity:.85;stroke-width:6;stroke-linejoin:round}
#rubble path{fill:#8d7b68;fill-opacity:.5;stroke:#d8c7ac;stroke-width:4;stroke-linejoin:round}
#melt path{fill:#be286e;fill-opacity:.34;stroke:#ff5aa0;stroke-width:3}
#dots path,#dots g{fill:none;stroke-linecap:round}
.dots-k1{stroke:#ffa369;stroke-opacity:.8;stroke-width:5.3}
.dots-k2{stroke:#ff6e52;stroke-opacity:.86;stroke-width:7}
.dots-k3{stroke:#ff3b4f;stroke-opacity:.92;stroke-width:9.5}
.dots-x3 path{stroke:#ffd659;stroke-opacity:.95;stroke-width:9}
.dots-x4 path{stroke:#8fd6ff;stroke-opacity:.85;stroke-width:8.5}
.dots-x5 path{stroke:#ffebbe;stroke-opacity:.95;stroke-width:15}
text{font-family:"Noto Sans JP","Hiragino Sans","Yu Gothic",sans-serif;stroke:#070a0f;stroke-width:5;paint-order:stroke;stroke-linejoin:round}
.mk{font-size:28px;fill:#d8dee6}.mk-dot{fill:#e8c468}
.ev{font-size:32px;font-weight:bold;fill:#ffffff}.ev-dot{fill:#ffffff}
.pl1{font-size:38px;font-weight:bold;fill:#eef3f7}.pl1-dot{fill:#ffffff}
.pl2{font-size:30px;fill:#b9c6d2}.pl2-dot{fill:#9fb0c0}
.pl3{font-size:24px;fill:#9aa7b4}.pl3-dot{fill:#5e6b78}
.pl4{font-size:20px;fill:#9aa7b4}.pl4-dot{fill:#5e6b78}
.pref{font-size:34px;letter-spacing:7px;fill:#5e6b78;stroke:none}
]]></style>"""


STYLE = re.sub(r"(^|,)#([a-z][a-z-]*)", r"\1[id=\2]", STYLE, flags=re.M)
STYLE = re.sub(r"#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})\b", lambda m: "rgb(%d,%d,%d)" % tuple(int(x, 16) for x in m.groups()), STYLE)
assert "#" not in STYLE


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("geojson")
    ap.add_argument("out", nargs="?", default=str(HERE.parent.parent / "svg" / "tokyo-incident-map.svg"))
    ap.add_argument("--split", default="", help="層ごとのSVGを書くフォルダ")
    ap.add_argument("--hide", default="")
    ap.add_argument("--show", default="")
    a = ap.parse_args()
    body, n = build(a.geojson, [x for x in a.hide.split(",") if x], [x for x in a.show.split(",") if x])
    head = (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" '
            f'viewBox="0 0 {SIZE} {SIZE}" width="{SIZE // 3}" height="{SIZE // 3}">\n')
    svg = fix(f"{head}<title>東京事変 災害拡散マップ（単体SVG）</title>\n{STYLE}\n{body}\n</svg>\n")
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(svg, encoding="utf-8")
    print(out, len(svg.encode()), "bytes", n, "dots")
    if a.split:
        d = Path(a.split)
        d.mkdir(parents=True, exist_ok=True)
        for old in d.glob("*.svg"):
            old.unlink()
        layers = re.findall(r"(<g id='([a-z0-9-]+)' inkscape:groupmode.*?\n</g>)(?=\n<g id=|\Z)", body, flags=re.S)
        for k, (xml, lid) in enumerate(layers):
            xml = xml.replace(" display='none'", "")
            one = fix(f"{head}{STYLE}\n{xml}\n</svg>").replace("\n", "")      # CSS の url("…") は改行を含められないので1行にする
            (d / f"{k:02d}-{lid}.svg").write_text(one, encoding="utf-8")
        print(len(layers), "層を", d, "に書いた")


def fix(svg):
    """CSS の background-image（data URI）に入れられる形にする: 引用符は単quote、`&` を使わない"""
    svg = svg.replace('"', "'")
    assert "&" not in svg.replace("&amp;", "") or True
    assert "&" not in svg, "& は Wikidot の module CSS で &amp; になる"
    return svg


if __name__ == "__main__":
    main()

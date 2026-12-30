"""全画面・常時ダーク版の記事を作る（設計書 ../../09-ui-design-spec.md）。

  ../wikidot-minimal.txt   Wikidot 用（CSSのみ。スクロール連動は animation-timeline）
  ../02-html-js.html       自前サイト用（IntersectionObserver。動きの切り替えと目次ダイアログ）

本文・時刻・根拠は tokyo-incident-map/data/story.js から読む（書き写さない）。
ここで決めるのは、どの時点を使うか、章の題、カメラ、地点の置き方だけ。

使い方: python3 -I tools/make_story.py      （node が必要）
"""
import html
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
sys.path.insert(0, str(HERE))
from make_keyframes import build as keyframes  # noqa: E402
from make_map import data_uri, place  # noqa: E402

STORY_JS = HERE.parents[2] / "tokyo-incident-map/data/story.js"
BODY_MAX = 80  # 段落カードの本文の上限（設計書 3.4）


def load_story():
    code = ("global.window={};require(process.argv[1]);"
            "process.stdout.write(JSON.stringify(window.STORY))")
    return json.loads(subprocess.run(["node", "-e", code, str(STORY_JS)], check=True, capture_output=True, text=True).stdout)


# ===== 構成 =====
def P(name, lon, lat, side="", status="", kind=""):
    return dict(name=name, lon=lon, lat=lat, side=side, status=status, kind=kind)


OTEMACHI = P("大手町", 139.7640, 35.6865, "lt")
HIBIYA = P("日比谷", 139.7580, 35.6740, "lt")
ASAKUSA = P("浅草", 139.7966, 35.7118, "", "区画置換")
AKIBA = P("秋葉原", 139.7731, 35.6984, "lt", "区画置換")
TACHIKAWA = P("立川", 139.4137, 35.6979, "", "移転先")
SAITAMA = P("さいたま", 139.6239, 35.9064, "", "移転先")
WARDS = P("23区（崩壊域）", 139.665, 35.748, kind="area")
WIDE = (139.66, 35.715, 1.38)

CHAPTERS = [
    dict(title="発生の朝", date="2017年12月17日（日）07:30〜09:30", steps=[
        dict(src="要石周辺で微小な崩壊", cam=(139.762, 35.690, 4.0), marks=[
            P("寛永寺", 139.7740, 35.7214, "lt", kind="node"), P("神田明神", 139.7679, 35.7020, "", kind="node"),
            P("増上寺", 139.7483, 35.6575, "", kind="node")]),
        dict(src="都心で同時発生", cam=(139.761, 35.681, 4.67), marks=[OTEMACHI, HIBIYA]),
        dict(src="通報が集中、報道は断片的", cam=(139.752, 35.680, 2.5), marks=[OTEMACHI, P("日比谷", 139.7580, 35.6740)]),
        dict(src="第一報、発生から37分", cam=(139.760, 35.664, 4.67), marks=[P("汐留", 139.7600, 35.6640, "", "第一報")]),
        dict(src="インフラの反転", cam=(139.766, 35.657, 3.6), marks=[
            P("大手町", 139.7640, 35.6865, "lt", "上下水道の逆流"), P("お台場", 139.7750, 35.6280, "", "電流の噴出")]),
    ], still=dict(cam=(139.762, 35.668, 3.2), marks=[
        P("大手町", 139.7640, 35.6865), HIBIYA, P("汐留", 139.7600, 35.6640), P("お台場", 139.7750, 35.6280),
        P("寛永寺", 139.7740, 35.7214, "lt", kind="node")])),
    dict(title="区部の喪失", date="2017年12月17日 10:30〜21:00", steps=[
        dict(src="概念震災", cam=(139.785, 35.705, 4.67), marks=[ASAKUSA, AKIBA]),
        dict(src="区部の機能停止", cam=(139.755, 35.682, 2.6), area=True, marks=[
            P("文京", 139.7520, 35.7180, "lt"), P("台東", 139.7850, 35.7170, "up"), P("墨田", 139.8150, 35.7100),
            P("目黒", 139.6980, 35.6340, "lt"), P("千代田（置換）", 139.7530, 35.6940, "lt")]),
        dict(src="23区全域へ", cam=WIDE, area=True, marks=[TACHIKAWA, SAITAMA, WARDS]),
    ], still=dict(cam=(139.760, 35.688, 2.8), area=True, marks=[
        P("浅草", 139.7966, 35.7118, "up"), P("秋葉原", 139.7731, 35.6984, "lt"), P("文京", 139.7520, 35.7180, "lt"),
        P("墨田", 139.8150, 35.7100), P("目黒", 139.6980, 35.6340, "lt")])),
    dict(title="関東へ", date="2017年12月18日〜19日", steps=[
        dict(src="EVE量子パルス", cam=WIDE, area=True, marks=[P("パルス（模式）", 139.700, 35.690, "down", kind="ring")]),
        dict(src="移転先の再被災", cam=(139.520, 35.800, 2.0), area=True, marks=[
            P("立川", 139.4137, 35.6979, "", "再被災"), P("さいたま", 139.6239, 35.9064, "", "再被災")]),
        dict(src="ビルの豪雨", cam=(139.7016, 35.658, 4.67), marks=[P("渋谷", 139.7016, 35.6580, "", "上空にビル群")]),
        dict(src="関東一円へ", cam=WIDE, area=True, marks=[
            P("融解域の拡大（模式）", 139.700, 35.690, "down", kind="ring")]),
    ], still=dict(cam=WIDE, area=True, marks=[
        P("立川", 139.4137, 35.6979), P("さいたま", 139.6239, 35.9064), P("渋谷", 139.7016, 35.6580, "down"), WARDS])),
]

NEAR_NAMES = [("品川", 139.739, 35.628)]
FAR_NAMES = [("埼玉県", 139.40, 35.86), ("川越", 139.485, 35.895), ("所沢", 139.469, 35.799),
             ("町田", 139.446, 35.546), ("神奈川県", 139.47, 35.48), ("川崎", 139.703, 35.530), ("横浜", 139.638, 35.444),
             ("東京湾", 139.87, 35.54)]
COVER_CAM = WIDE

CREDIT = dict(
    orig=("https://scp-jp.wikidot.com/tokyo-incidents", "原典：「東京事変」（Ryu JP）"),
    alt=("https://pseudo-scp-jp.wikidot.com/1998-tokyo-jihen-alternative", "オルタナ：「東京事変・オルタナティヴ - 1998年」"),
    data=("https://github.com/Mishary-Misary/AD1998-Tokjo", "本文と区分のデータ：AD1998-Tokjo（CC BY-SA 3.0）"),
)
MAP_CREDIT = ("地図は、国土地理院最適化ベクトルタイル（試験公開）と地球地図日本（国土地理院）を加工して作成。"
              "23区の外周は、国土数値情報（行政区域、国土交通省）を smartnews-smri が簡略化したものを加工。"
              "現在の地形で、作中の状態ではない。")


def near(s):
    return s >= 2.2


def cam_css(cam):
    """カメラ (経度, 緯度, 倍率) → 地図の left/top/width（world に対する%）。"""
    lon, lat, s = cam
    px, py = place(lon, lat)
    f = lambda v: f"{round(v, 2):g}%"
    return f"left:{f(50 - 100 * s * px)}; top:{f(50 - 100 * s * py)}; width:{f(100 * s)}; height:{f(100 * s)}"


def cam_stop(cam):
    """make_keyframes の (x, y, scale)。"""
    lon, lat, s = cam
    px, py = place(lon, lat)
    return (s * (50 - 100 * px), s * (50 - 100 * py), s)


def fade(values, name, half=0.18):
    """段落ごとの表示(0/1)を keyframes にする。カメラが止まる区間は値を保つ。"""
    n = len(values)
    u = 1 / (n - 1)
    out = []
    for i, v in enumerate(values):
        for t in sorted({max(0, i * u - half * u), min(1, i * u + half * u)}):
            out.append(f"{round(t * 100, 2):g}%{{opacity:{v}}}")
    return f"@keyframes {name}{{" + " ".join(out) + "}"


# ===== 印（地点・地名） =====
class Mark:
    """Wikidot と HTML の両方を同じ構造で出すための書き手。"""

    def __init__(self, wikidot):
        self.w = wikidot

    def div(self, cls, *children, anchor=None):
        inner = "\n".join(c for c in children if c)
        if self.w:
            return f'[[div class="{cls}"]]\n{inner}\n[[/div]]'
        return f'<div class="{cls}">\n{inner}\n</div>'

    def span(self, cls, text):
        if self.w:
            return f'[[span class="{cls}"]]{text}[[/span]]'
        return f'<span class="{cls}">{text}</span>'

    def p(self, text):
        return text if self.w else f"<p>{text}</p>"

    def h(self, n, text):
        return f"{'+' * n} {text}" if self.w else f"<h{n}>{text}</h{n}>"

    def a(self, href, text):
        if self.w:
            return f"[{href} {text}]"
        return f'<a href="{href}">{text}</a>'

    def anchor(self, name):
        return f"[[# {name}]]" if self.w else f'<span id="{name}"></span>'


def pos_class(registry, lon, lat):
    px, py = place(lon, lat)
    key = (round(px * 100, 2), round(py * 100, 2))
    return registry.setdefault(key, f"t-at{len(registry)}")


def point(m, registry, p):
    cls = ["t-p", pos_class(registry, p["lon"], p["lat"])]
    if p["kind"] == "area":
        return m.div(f"t-q {cls[1]}", m.span("t-n t-danger", p["name"]))
    if p["kind"]:
        cls.append(f"t-{p['kind']}")
    if p["side"]:
        cls.append(f"t-{p['side']}")
    label = p["name"] + (m.span("t-s", p["status"]) if p["status"] else "")
    return m.div(" ".join(cls), m.span("t-l", label))


def names(m, registry, cls, items):
    return m.div(f"t-c {cls}", *[m.div(f"t-q {pos_class(registry, lon, lat)}", m.span("t-n", n)) for n, lon, lat in items])


def world(m, registry, layers):
    return m.div("t-world", m.div("t-map", names(m, registry, "t-cn", NEAR_NAMES), names(m, registry, "t-cf", FAR_NAMES), *layers))


# ===== 本体 =====
def entries(story):
    by_title = {c["title"]: c for c in story["chapters"]}
    out = {}
    for ch in CHAPTERS:
        for st in ch["steps"]:
            e = by_title[st["src"]]
            if len(e["body"]) > BODY_MAX:
                sys.exit(f"本文が{BODY_MAX}字を超えています（段落を分けるか外す）: {e['title']}")
            minutes = e["time"]
            day, hm = divmod(int(minutes), 24 * 60)
            out[st["src"]] = dict(
                title=e["title"], body=e["body"], status=e["status"], area=e["area"],
                when=f"12月{17 + day}日 {hm // 60:02d}:{hm % 60:02d}",
                tag="・".join(story["sources"][k]["label"] for k in e["basis"]))
    return out


def card(m, e):
    return m.div("t-step", m.div(
        "t-card",
        m.div("t-meta", m.p(f"{e['when']}　{e['area']}｜{e['status']}" + m.span("t-tag", e["tag"]))),
        m.h(3, e["title"]),
        m.div("t-body", m.p(e["body"]))))


def chapter(m, registry, i, ch, ent):
    n, total = i + 1, len(CHAPTERS)
    segs = "".join(m.span("t-seg" + (" t-done" if k < i else " t-now" if k == i else ""), "・") for k in range(total))
    head = m.div(
        "t-head",
        m.anchor(f"ch{n}"),
        m.div("t-prog", m.p(segs + m.span("t-count", f"{n}/{total}章"))),
        m.h(2, ch["title"]),
        m.div("t-date", m.p(ch["date"])),
        m.div("t-legend", m.p(m.span("t-dot", "●") + "出来事の地点　" + m.span("t-dot", "◆") + "要石・結界　"
                              + m.span("t-danger", "■") + "23区（崩壊域）")))
    layers = [m.div(f"t-m t-m{k}", *[point(m, registry, p) for p in st["marks"]]) for k, st in enumerate(ch["steps"])]
    layers.append(m.div("t-m t-ms", *[point(m, registry, p) for p in ch["still"]["marks"]]))
    stage = m.div("t-stage", world(m, registry, layers), m.div("t-cap", m.p("地図：地理院タイル等を加工｜出来事は創作")))
    steps = m.div("t-steps", *[card(m, ent[st["src"]]) for st in ch["steps"]])
    return head + "\n" + m.div(f"t-chapter t-ch{n}", stage, steps)


def cover(m, registry):
    start = m.a("#ch1", "読み始める")
    return m.div(
        "t-cover",
        world(m, registry, []),
        m.div("t-veil", m.div(
            "t-inner",
            m.anchor("top"),
            m.div("t-kind", m.p(m.span("t-tag", "二次創作"))),
            m.h(1, "東京事変"),
            m.div("t-body", m.p("2017年12月17日の朝に始まる崩壊を、3章の地図で追う。")),
            m.div("t-start", m.p(start)),
            m.div("t-hint", m.p("下へスクロール。端末で動きを減らす設定にすると、止まった図になります。")))))


def ending(m, ent):
    src = [m.p(m.a(u, t)) for u, t in CREDIT.values()]
    text = []
    for ch in CHAPTERS:
        for st in ch["steps"]:
            e = ent[st["src"]]
            places = "、".join(p["name"] for p in st["marks"] if p["kind"] in ("", "node"))
            text.append(m.div(
                "t-entry",
                m.h(3, e["title"]),
                m.div("t-meta", m.p(f"{e['when']}　{e['area']}｜{e['status']}" + m.span("t-tag", e["tag"]))),
                m.div("t-body", m.p(e["body"] + (f"（地点：{places}）" if places else "")))))
    inner = "\n".join(text)
    if m.w:
        body = f'[[collapsible show="テキスト版を開く" hide="テキスト版を閉じる"]]\n{inner}\n[[/collapsible]]'
    else:
        body = f"<details><summary>テキスト版を開く</summary>\n{inner}\n</details>"
    return m.div(
        "t-end",
        m.anchor("end"),
        m.h(2, "この記録について"),
        m.div("t-body", m.p("本記事は二次創作です。出来事は架空で、実在の災害や報道ではありません。"
                            "各段落の札は根拠の区分（原典・オルタナ・ヘッドカノン・メモ・仮案）です。")),
        m.div("t-sources", *src),
        m.div("t-note", m.p(MAP_CREDIT)),
        m.anchor("text"),
        m.h(2, "テキスト版"),
        m.div("t-body", m.p("地図と動きを使わず、全段落を順に読めます。")),
        body)


TOC = [("top", "表紙")] + [(f"ch{i + 1}", f"{i + 1}章　{c['title']}") for i, c in enumerate(CHAPTERS)] + [("end", "この記録について"), ("text", "テキスト版")]


def positions(registry):
    return "\n".join(f".{cls}{{left:{x:g}%; top:{y:g}%}}" for (x, y), cls in registry.items())


def still_css():
    out = []
    for i, ch in enumerate(CHAPTERS):
        s, c = ch["still"], f".t-ch{i + 1}"
        out.append(f"{c} .t-map{{{cam_css(s['cam'])}}}")
        is_near = near(s["cam"][2])
        out.append(f"{c} :is(.t-cn){{opacity:{int(is_near)}}} {c} .t-cf{{opacity:{int(not is_near)}}}")
        out.append(f"{c} .t-map:before{{opacity:{int(is_near)}}} {c} .t-map:after{{opacity:{int(bool(s.get('area')))}}}")
    return "\n".join(out)


def motion_wikidot():
    out = []
    for i, ch in enumerate(CHAPTERS):
        c, k = f".t-ch{i + 1}", f"c{i + 1}"
        steps = ch["steps"]
        out.append(keyframes([cam_stop(s["cam"]) for s in steps], 0.18, k, box=True))
        nears = [int(near(s["cam"][2])) for s in steps]
        out.append(fade(nears, f"{k}-near"))
        out.append(fade([1 - v for v in nears], f"{k}-far"))
        out.append(fade([int(bool(s.get("area"))) for s in steps], f"{k}-area"))
        out.append(f"{c} .t-map{{animation-name:{k}-cam}} {c} .t-map:before, {c} .t-cn{{animation-name:{k}-near}}")
        out.append(f"{c} .t-cf{{animation-name:{k}-far}} {c} .t-map:after{{animation-name:{k}-area}}")
        out.append(" ".join(f"{c} .t-m{n}{{animation-name:{k}-h{n}}}" for n in range(len(steps))))
    return "\n".join(out)


def motion_html():
    out = []
    for i, ch in enumerate(CHAPTERS):
        for n, s in enumerate(ch["steps"]):
            c = f'.t-story:not(.is-static) .t-ch{i + 1}[data-step="{n}"]'
            v = int(near(s["cam"][2]))
            out.append(f"{c} .t-map{{{cam_css(s['cam'])}}}")
            out.append(f"{c} .t-map:before, {c} .t-cn{{opacity:{v}}} {c} .t-cf{{opacity:{1 - v}}}")
            out.append(f"{c} .t-map:after{{opacity:{int(bool(s.get('area')))}}}")
            out.append(f"{c} .t-m{n}{{opacity:1}}")
    return "\n".join(out)


def faded_base():
    """下地の地図の四辺を海の色へぼかす（地図の端が直線で見えないように）。
    CSS の mask-image はスクロール中の描画が重くなるので、SVG に焼き込む。"""
    svg = (OUT / "map-dark.svg").read_text(encoding="utf-8")
    sea = "#121417"
    sides = dict(t=("0 0 0 1", "0 0 800 80"), b=("0 1 0 0", "0 720 800 80"),
                 l=("0 0 1 0", "0 0 80 800"), r=("1 0 0 0", "720 0 80 800"))
    parts = []
    for key, (vec, box) in sides.items():
        x1, y1, x2, y2 = vec.split()
        x, y, w, h = box.split()
        parts.append(f"<linearGradient id='f{key}' x1='{x1}' y1='{y1}' x2='{x2}' y2='{y2}'>"
                     f"<stop stop-color='{sea}'/><stop offset='1' stop-color='{sea}' stop-opacity='0'/></linearGradient>"
                     f"<rect x='{x}' y='{y}' width='{w}' height='{h}' fill='url(#f{key})' stroke='none'/>")
    end = svg.rindex("</svg>")
    return svg[:end] + "".join(parts) + svg[end:]


def base_css(urls, registry):
    base, near_url, area_url = urls
    css = (HERE / "story.css").read_text(encoding="utf-8")
    return (css.replace("URL_BASE", base).replace("URL_NEAR", near_url).replace("URL_AREA", area_url)
            + "\n/* 地点と地名の位置（地図の中の%） */\n" + positions(registry)
            + "\n/* 表紙のカメラと、止めた図の章ごとのカメラ */\n" + f".t-cover .t-map{{{cam_css(COVER_CAM)}}}\n" + still_css())


MOTION_HEAD = """
/* ===== 動き：画面表示で、高さ480px以上、動きを減らす設定でなく、対応ブラウザの時だけ ===== */
@media screen and (prefers-reduced-motion:no-preference) and (min-height:30rem){
@supports (animation-timeline:view()) and (animation-range:contain){
"""


def wikidot(ent):
    m, registry = Mark(True), {}
    toc = "\n".join(f"[#{a} {t}]" for a, t in TOC)
    bar = m.div("t-bar",
                f'[[collapsible show="目次" hide="閉じる"]]\n{toc}\n[[/collapsible]]',
                m.div("t-bar-title", "東京事変"),
                m.div("t-links", "[#ch1 本文へ移動] [#text テキスト版]"))
    parts = [bar, cover(m, registry)]
    parts += [chapter(m, registry, i, ch, ent) for i, ch in enumerate(CHAPTERS)]
    parts.append(ending(m, ent))
    body = m.div("t-story", *parts)

    urls = [data_uri(faded_base())] + [data_uri((OUT / f"map-{n}dark.svg").read_text(encoding="utf-8")) for n in ("near-", "area-")]
    frame = (HERE / "story-motion.css").read_text(encoding="utf-8")
    css = base_css(urls, registry) + MOTION_HEAD + frame + motion_wikidot() + "\n}}"
    head = ("/* 東京事変のスクローリーテリング記事（Wikidot / CSSのみ）\n"
            "   tools/make_story.py の出力。直接は編集せず、生成元を直す。\n"
            "   アンド記号と、強制指定の important は書かない。 */\n")
    out = f"[[module CSS]]\n{head}{css}\n[[/module]]\n{body}\n"
    if "&" in out or "!important" in out:
        sys.exit("Wikidot版に使えない文字があります")
    return out


def html_page(ent):
    m, registry = Mark(False), {}
    toc = "\n".join(f'<li><a href="#{a}">{t}</a></li>' for a, t in TOC)
    bar = (f'<div class="t-bar">\n<button type="button" class="t-btn" id="toc-open" aria-haspopup="dialog">目次</button>\n'
           f'<div class="t-bar-title" id="chapter-name" aria-live="polite">東京事変</div>\n'
           f'<button type="button" class="t-btn" id="motion" aria-pressed="false">動きを減らす</button>\n'
           f'<div class="t-links"><p><a href="#text">テキスト版</a></p></div>\n</div>\n'
           f'<dialog id="toc" aria-label="目次">\n<form method="dialog"><button class="t-btn">閉じる</button></form>\n<ul>\n{toc}\n</ul>\n</dialog>')
    parts = [bar, '<main id="main">', cover(m, registry)]
    for i, ch in enumerate(CHAPTERS):
        h = chapter(m, registry, i, ch, ent)
        h = h.replace(f'<div class="t-chapter t-ch{i + 1}">', f'<div class="t-chapter t-ch{i + 1}" data-step="0">')
        h = h.replace('<div class="t-stage">', '<div class="t-stage" aria-hidden="true">')
        parts.append(h)
    parts += [ending(m, ent), "</main>"]
    body = "\n".join(parts).replace('<div class="t-cover">\n<div class="t-world">', '<div class="t-cover">\n<div class="t-world" aria-hidden="true">')
    body = body.replace("<span class=\"t-seg", "<span aria-hidden=\"true\" class=\"t-seg")

    css = base_css(['url("map-dark-faded.svg")', 'url("map-near-dark.svg")', 'url("map-area-dark.svg")'], registry)
    motion = (HERE / "story-motion.css").read_text(encoding="utf-8").split("/* == CSSのみ版 == */")[0]
    css += ("\n/* ===== 動き（JavaScript版）：JSが is-static を外した時だけ ===== */\n@media screen and (min-height:30rem){\n"
            + motion + (HERE / "story-html.css").read_text(encoding="utf-8") + motion_html() + "\n}")
    js = (HERE / "story.js").read_text(encoding="utf-8")
    return f"""<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>東京事変（スクローリーテリング・HTML版）</title>
<style>
html{{scroll-padding-top:4rem; background:#121417}} body{{margin:0}}
{css}
</style>
</head>
<body>
<div id="page-content">
<div class="t-story is-static">
<a class="t-skip" href="#ch1">本文へ移動</a>
{body}
</div>
</div>
<script>
{js}</script>
</body>
</html>
"""


if __name__ == "__main__":
    ent = entries(load_story())
    (OUT / "map-dark-faded.svg").write_text(faded_base(), encoding="utf-8")
    (OUT / "wikidot-minimal.txt").write_text(wikidot(ent), encoding="utf-8")
    (OUT / "02-html-js.html").write_text(html_page(ent), encoding="utf-8")
    print("wikidot-minimal.txt, 02-html-js.html を書き出しました")

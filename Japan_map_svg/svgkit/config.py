"""窓（日本・関東・東京・親）ごとの範囲・細かさ・載せるものの設定。ここを直せば出力が変わる。

LayerSel の意味
  classes = {等級: 範囲}   鉄道・道路。等級ごとに、載せる範囲（経度緯度の bbox。None なら窓の全体）
  bbox                       市区町村界の範囲
  tiers                      地名の階層（places.py の1〜4）
"""
from __future__ import annotations

from dataclasses import dataclass, field

from lib.geo import Frame
from lib.lod import Graded, Uniform

CENTER = (139.767, 35.681)                 # 細かさの中心（東京駅）

# bbox は (西, 南, 東, 北)
KANTO7_BBOX = (138.2, 34.7, 141.2, 37.3)   # 1都6県（茨城・栃木・群馬・埼玉・千葉・東京・神奈川）の外側
TOKYO_BBOX = (139.0, 35.2, 140.2, 36.0)    # 東京の窓（23区・多摩・川崎・横浜北部・さいたま南部・千葉西部）


@dataclass
class LayerSel:
    classes: dict | None = None
    bbox: tuple | None = None
    tiers: set | None = None


@dataclass
class Window:
    name: str
    title: str
    frame: Frame
    profile: object
    nd: int                                  # 座標の小数の桁数（0=約111m、1=約11m）
    px_mult: float = 1.0                     # 線・文字の太さの倍率（拡大して見る窓ほど大きく）
    layers: dict = field(default_factory=dict)
    hidden: set = field(default_factory=set)
    pad: float = 0.03                        # 窓の外にも、この割合だけ描く（端で切れて見えないように）


WINDOWS = {
    "japan": Window(
        "japan", "日本全体", Frame(122.0, 154.5, 24.0, 46.0), Uniform(0.015), nd=0, px_mult=0.8,
        layers={"sea": LayerSel(), "land": LayerSel(), "coast": LayerSel(), "border-pref": LayerSel(),
                "rail": LayerSel(classes={1: None}), "road": LayerSel(classes={1: None}),
                "prefs": LayerSel(), "places-1": LayerSel(tiers={1})}),
    "kanto": Window(
        "kanto", "関東", Frame(135.7, 142.9, 33.5377, 39.3623), Uniform(0.003), nd=1, px_mult=1.0,
        layers={"sea": LayerSel(), "land": LayerSel(), "coast": LayerSel(), "border-pref": LayerSel(),
                "border-muni": LayerSel(bbox=KANTO7_BBOX),
                "rail": LayerSel(classes={1: None, 2: None}), "road": LayerSel(classes={1: None, 2: None}),
                "prefs": LayerSel(), "places-1": LayerSel(tiers={1}), "places-2": LayerSel(tiers={2}),
                "places-3": LayerSel(tiers={3})},
        hidden={"places-3"}),
    "tokyo": Window(
        "tokyo", "東京", Frame(139.0, 140.2, 35.2, 36.0), Uniform(0.0004), nd=1, px_mult=1.6,
        layers={"sea": LayerSel(), "land": LayerSel(), "coast": LayerSel(), "border-pref": LayerSel(),
                "border-muni": LayerSel(),
                "rail": LayerSel(classes={1: None, 2: None}), "road": LayerSel(classes={1: None, 2: None, 3: None}),
                "prefs": LayerSel(), "places-1": LayerSel(tiers={1}), "places-2": LayerSel(tiers={2}),
                "places-3": LayerSel(tiers={3}), "places-4": LayerSel(tiers={4})}),
    # 親：既存の単体SVGと同じ範囲（物語の地図の四方に100%）を1枚で。東京ほど細かく、遠いほど粗く。
    "master": Window(
        "master", "親（日本〜関東を1枚、中心ほど細かく）", Frame(132.1, 146.5, 30.6, 42.3),
        Graded(t0=0.0005, t1=0.010, r0=0.3, r1=3.0, center=CENTER), nd=1, px_mult=1.0,
        layers={"sea": LayerSel(), "land": LayerSel(), "coast": LayerSel(), "border-pref": LayerSel(),
                "border-muni": LayerSel(bbox=KANTO7_BBOX),
                "rail": LayerSel(classes={1: None, 2: None}),
                "road": LayerSel(classes={1: None, 2: None, 3: TOKYO_BBOX}),
                "prefs": LayerSel(), "places-1": LayerSel(tiers={1}), "places-2": LayerSel(tiers={2}),
                "places-3": LayerSel(tiers={3}), "places-4": LayerSel(tiers={4})},
        hidden={"places-3", "places-4"}),
}

# 層の並び（下から上）と、ファイル名・表示名
LAYER_ORDER = [
    ("sea", "00-sea", "海"), ("land", "01-land", "陸"), ("coast", "02-coast", "海岸線"),
    ("border-muni", "03-border-muni", "市区町村界"), ("border-pref", "04-border-pref", "都道府県界"),
    ("rail", "05-rail", "鉄道"), ("road", "06-road", "道路"), ("prefs", "07-prefs", "県名"),
    ("places-1", "08-places-1", "地名 階層1"), ("places-2", "09-places-2", "地名 階層2"),
    ("places-3", "10-places-3", "地名 階層3"), ("places-4", "11-places-4", "地名 階層4"),
]

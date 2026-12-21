"""座標系 WORLD と、緯度経度・現行座標との変換。

WORLD座標（この道具が出すSVGの座標は、すべてこれ）
    x = (経度 - 139.0) * cos(36°) * 1000
    y = (36.0 - 緯度) * 1000            （北が上）
1単位 = 緯度0.001度 = 約111m。等距円筒図法で、基準緯度は36度（現行の地図と同じ縮尺）。
日本・関東・東京のSVGは、この同じ座標空間の viewBox（窓）が違うだけ。重ねても、ラベルを使い回してもずれない。

numpy の配列をそのまま渡せる（スカラーでも配列でもよい）。
"""
from __future__ import annotations

import math
from dataclasses import dataclass

LON0, LAT0 = 139.0, 36.0     # 原点（経度・緯度）
PHI0 = 36.0                  # 経度方向の縮尺の基準緯度（度）
K = 1000.0                   # 緯度1度あたりの単位数
COS = math.cos(math.radians(PHI0))


def lonlat_to_world(lon, lat):
    return (lon - LON0) * COS * K, (LAT0 - lat) * K


def world_to_lonlat(x, y):
    return x / (COS * K) + LON0, LAT0 - y / K


# ---- 現行（Wikidot版・既存の単体SVG）の座標との変換 -------------------------------------
# 物語の地図: 経度136.9〜141.7、緯度34.5085〜38.3915 が 0〜2500 の正方形。
# Wikidot版の単体SVGは、その四方に100%ずつ足した 7500 四方（原点は物語の地図の左上から -2500）。
STORY = dict(west=136.9, east=141.7, north=38.3915, south=34.5085)


def lonlat_to_story(lon, lat, margin=0.0):
    """経度緯度 → 物語の地図の座標（margin=0 で 0〜2500、1.0 で既存の7500四方の単体SVG）"""
    s = STORY
    off = 2500.0 * margin
    return (off + (lon - s["west"]) / (s["east"] - s["west"]) * 2500.0,
            off + (s["north"] - lat) / (s["north"] - s["south"]) * 2500.0)


def story_p_to_lonlat(px, py):
    """data.json などにある、物語の地図の0〜1の座標 → 経度緯度"""
    s = STORY
    return s["west"] + px * (s["east"] - s["west"]), s["north"] - py * (s["north"] - s["south"])


@dataclass(frozen=True)
class Frame:
    """窓（描く範囲）。経度緯度で持ち、viewBox はWORLD座標で返す。"""
    west: float
    east: float
    south: float
    north: float

    @property
    def bbox(self):  # shapely の box() の順（西・南・東・北）
        return (self.west, self.south, self.east, self.north)

    def viewbox(self):
        x0, y0 = lonlat_to_world(self.west, self.north)
        x1, y1 = lonlat_to_world(self.east, self.south)
        return x0, y0, x1 - x0, y1 - y0

    def contains(self, lon, lat):
        return self.west <= lon <= self.east and self.south <= lat <= self.north

    def padded(self, ratio):
        dw, dh = (self.east - self.west) * ratio, (self.north - self.south) * ratio
        return Frame(self.west - dw, self.east + dw, self.south - dh, self.north + dh)

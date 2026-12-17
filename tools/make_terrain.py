"""事象分布に使う陸・海・起伏のグリッドを作り、scrollytelling/data/terrain.js に書き出す。

入力:
  japan.geojson  https://github.com/dataofjapan/land （出典: 地球地図日本）
  etopo1.jpg     PyPI の basemap-data に含まれる NOAA ETOPO1 の陰影段彩図
使い方:
  python3 tools/make_terrain.py <japan.geojson> <etopo1.jpg>
依存: numpy, Pillow
"""
import base64
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WEST, SOUTH, STEP, COLS, ROWS = 135.5, 33.0, 0.0125, 600, 520
SCALE = 4  # 海岸線を滑らかにするための拡大率
# 東京湾（富津岬と観音崎を結ぶ線より奥）
TOKYO_BAY = [(139.74, 35.25), (139.80, 35.31), (140.10, 35.40), (140.15, 35.65), (139.90, 35.72),
             (139.70, 35.65), (139.60, 35.45), (139.65, 35.28)]
# 粗い標高図では山地に見える、人の住む盆地 (経度, 緯度, 東西の半径, 南北の半径)
BASINS = [
    (138.57, 35.65, 0.17, 0.12), (138.81, 35.48, 0.11, 0.09), (138.52, 36.29, 0.19, 0.12), (138.25, 36.40, 0.13, 0.09),
    (138.19, 36.63, 0.13, 0.17), (137.96, 36.20, 0.11, 0.21), (138.10, 36.03, 0.10, 0.08), (137.93, 35.75, 0.09, 0.30),
    (139.04, 36.66, 0.11, 0.09), (139.08, 36.00, 0.09, 0.09), (139.92, 37.50, 0.15, 0.17), (140.36, 37.40, 0.13, 0.20),
    (140.21, 37.13, 0.15, 0.11), (140.47, 37.76, 0.15, 0.13), (140.33, 38.25, 0.13, 0.35), (138.95, 37.15, 0.11, 0.16),
]


def pixel(lng, lat):
    north = SOUTH + STEP * ROWS
    return ((lng - WEST) / STEP * SCALE, (north - lat) / STEP * SCALE)


def rasterize(polygons):
    image = Image.new("L", (COLS * SCALE, ROWS * SCALE), 0)
    draw = ImageDraw.Draw(image)
    for ring in polygons:
        draw.polygon([pixel(x, y) for x, y in ring], fill=255)
    return np.asarray(image.resize((COLS, ROWS), Image.BOX), dtype=np.float32) / 255


def blur(array, radius):
    image = Image.fromarray(np.uint8(np.clip(array, 0, 1) * 255))
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255


def main(geojson, etopo):
    rings = []
    for feature in json.loads(Path(geojson).read_text(encoding="utf-8"))["features"]:
        geometry = feature["geometry"]
        parts = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        rings += [part[0] for part in parts]
    land = rasterize(rings)
    bay = rasterize([TOKYO_BAY]) * (1 - land)

    # 段彩図の緑の強さから、低地=1、山地=0.25 の重みを作る
    rgb = Image.open(etopo).convert("RGB")
    width, height = rgb.size
    left, right = [(lng + 180) / 360 * width for lng in (WEST, WEST + STEP * COLS)]
    top, bottom = [(90 - lat) / 180 * height for lat in (SOUTH + STEP * ROWS, SOUTH)]
    crop = np.asarray(rgb.resize((COLS, ROWS), Image.BILINEAR, box=(left, top, right, bottom)), dtype=np.float32)
    greenness = crop[:, :, 1] - crop[:, :, 0]
    relief = blur(np.clip((greenness + 25) / 80, 0, 1), 4) * 0.75 + 0.25

    lng = WEST + STEP * (np.arange(COLS) + 0.5)
    lat = SOUTH + STEP * (ROWS - np.arange(ROWS) - 0.5)
    for x, y, rx, ry in BASINS:
        distance = np.hypot((lng[None, :] - x) / rx, (lat[:, None] - y) / ry)
        mix = np.clip((1.4 - distance) / 0.8, 0, 1)
        relief = relief * (1 - mix) + np.maximum(relief, 0.85) * mix

    # 海は認知件数が少ない扱い。沖ほど減らし、東京湾はやや多め
    open_sea = 0.06 + 0.26 * blur(land, 14)
    sea = np.where(bay > 0.3, 0.45, open_sea)
    weight = blur(land * relief + (1 - land) * sea, 1.6)

    solid = (land + bay) > 0.5
    packed = np.uint8(np.clip(weight * 127, 0, 127)) | (np.uint8(solid) << 7)
    data = base64.b64encode(packed[::-1].tobytes()).decode()  # 南の行から並べる

    out = Path(__file__).resolve().parent.parent / "scrollytelling" / "data" / "terrain.js"
    out.write_text(
        "/* tools/make_terrain.py で生成。出典: 地球地図日本（国土地理院）、NOAA ETOPO1 */\n"
        f'window.TERRAIN = {{ west: {WEST}, south: {SOUTH}, step: {STEP}, cols: {COLS}, rows: {ROWS}, data: "{data}" }};\n',
        encoding="utf-8",
    )
    Image.fromarray(np.uint8(packed & 127) * 2).save("/tmp/geo/weight.png")
    print(out, len(data))


if __name__ == "__main__":
    main(*sys.argv[1:3])

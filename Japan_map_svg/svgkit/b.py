#!/usr/bin/env python3
"""手法B：国土地理院最適化ベクトルタイル（PMTiles）から中間形式を作る。手元のPCで実行する。

  python3 b.py probe                    # 東京駅付近のタイルを、ズームごとに調べる（層・属性の値・面の被覆率）。最初に1回
  python3 b.py fetch                    # 全部の帯を取得して data/b/ に書く（中断しても、取得済みのタイルは再利用）
  python3 b.py fetch --bands 10:2.6     # 帯を絞る（"ズーム:半径（度）"。例は、ズーム10で東京駅から2.6度まで）
  python3 b.py merge                    # 取得済みの帯を data/b/ に合わせ直し、帯ごとの欠落を報告する
  python3 b.py report                   # data/b/ の、帯ごとの欠落を報告する
  python3 b.py fill-gaps                # 【応急】既にある data/b/ の抜け（陸・海岸線・市区町村界）を data/a/ で埋める

  --file 手元の.pmtiles                  # ネットから取らず、ダウンロード済みのファイルを使う
  --url  https://…/optimal_bvmap-v1.pmtiles   # 既定は国土地理院の公開URL

帯（band）：東京駅からの距離で、取るズームを変える。中心ほど高いズーム（細かい）、外ほど低いズーム。
既定は BANDS を参照。タイル数の目安は合計で約2,300枚。国土地理院の試験公開データなので、間隔をあけて取る（--delay）。

使うレイヤー（map-style.js と同じ）
  AdmArea 陸 / Cstline 海岸線 / WA 水域 / AdmBdry 行政界（vt_code 1211=都道府県界、1212=市区町村界）
  RdCL 道路中心線（vt_rdctg で等級）/ RailCL 鉄道（vt_rtcode が JR か、vt_railstate が地下・トンネルか）

【ズームによってタイルの中身が違う】（2026-12-22 に実タイルで分かったこと）
  map-style.js は、ズーム8以上では背景を「陸の色」にして、その上に水域 WA を海の色で塗る。つまり
  ズーム8〜12のタイルには、陸の面 AdmArea も海岸線 Cstline も入っていない（ズーム6と14には入っている）。
  市区町村界（vt_code 1212）も、ズーム10のタイルには入っていなかった。
  そこで、帯ごとに欠落を検出して補う：
    陸      AdmArea が無い帯は、「タイルがある範囲 − 水域WA」で作る。それも無ければ data/a/ の陸で補う。
    海岸線  Cstline が無い帯は、陸の輪郭から作る（帯の縁は除く）。
    市区町村界  取れなかった帯は、高いズーム（既定12）のタイルから、1都6県の範囲だけ補う（--muni-zoom）。
  どう補ったかは、取得の最後の「帯ごとの報告」に出る。

依存： pip install -r requirements-b.txt   （shapely numpy pmtiles mapbox-vector-tile）
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import io
import json
import math
import sys
import time
import urllib.request
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import mapbox_vector_tile  # noqa: E402
import numpy as np  # noqa: E402
import shapely  # noqa: E402
from pmtiles.tile import Compression, Entry, deserialize_header, find_tile, read_varint, zxy_to_tileid  # noqa: E402
from shapely.geometry import Polygon, box, shape  # noqa: E402
from shapely.ops import linemerge, unary_union  # noqa: E402

from config import CENTER, KANTO7_BBOX  # noqa: E402
from lib import geo  # noqa: E402
from lib.dataset import NAMES, _load, save_features  # noqa: E402

DEFAULT_URL = "https://cyberjapandata.gsi.go.jp/xyz/optimal_bvmap-v1/optimal_bvmap-v1.pmtiles"
FRAME = (122.0, 24.0, 154.5, 46.0)                     # 取る範囲の外枠（西,南,東,北）。日本の窓と同じ
RAW = HERE / "data" / "raw" / "b"
OUT = HERE / "data" / "b"
A_DIR = HERE / "data" / "a"

# (ズーム, 東京駅からの外側の半径[度]。0 は「残り全部（外枠まで）」, 取る道路の最大等級, 市区町村界を取るか)
BANDS = [
    (14, 0.35, 3, True),     # 約39km。23区・川崎・横浜北部
    (12, 1.0, 2, True),      # 約110km
    (10, 2.6, 2, True),      # 約290km。関東全域
    (8, 5.0, 2, False),
    (6, 0.0, 1, False),      # 残り（日本全体）
]
MUNI_ZOOM = 12               # 市区町村界が取れない帯を補うズーム

# 属性 → 等級（ここを直せば、載せるものが変わる。probe で値を確かめてから）
ROAD_CLS = {"高速自動車国道等": 1, "国道": 2, "主要道路": 2, "都道府県道": 3, "市区町村道等": 4}
PREF_CODE, MUNI_CODE = 1211, 1212
UNDERGROUND = ("トンネル", "地下")
WATER_MIN_TILE_FRAC = 1 / 64     # 水域を陸の穴・海岸線にする最小の大きさ（タイルの幅に対する割合）。それより小さい池・川は無視


def classify_rail(p):
    return 1 if p.get("vt_rtcode") == "JR" and p.get("vt_railstate") not in UNDERGROUND else 2


def classify_road(p):
    return ROAD_CLS.get(p.get("vt_rdctg"))


# ---- PMTiles の読み込み（ヘッダ・ディレクトリをキャッシュして、タイル1枚=1リクエストに近づける）-------------
def http_source(url):
    def get(offset, length):
        last = None
        for k in range(4):
            try:
                req = urllib.request.Request(url, headers={"Range": f"bytes={offset}-{offset + length - 1}",
                                                           "User-Agent": "AD1998-Tokjo-svgkit"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = r.read()
                    if r.status == 200 and len(data) > length:      # Range を無視されたとき
                        data = data[offset:offset + length]
                    return data
            except Exception as e:  # noqa: BLE001
                last = e
                time.sleep(1.5 * (k + 1))
        raise RuntimeError(f"取得に失敗: {url} {offset}+{length}: {last}")
    return get


def file_source(path):
    f = open(path, "rb")

    def get(offset, length):
        f.seek(offset)
        return f.read(length)
    return get


class PMReader:
    def __init__(self, get_bytes):
        self.get_bytes = get_bytes
        self.h = deserialize_header(get_bytes(0, 127))
        self._dirs = {}

    def _dir(self, offset, length):
        key = (offset, length)
        if key not in self._dirs:
            buf = self.get_bytes(offset, length)
            if self.h["internal_compression"] == Compression.GZIP:
                buf = gzip.decompress(buf)
            elif self.h["internal_compression"] != Compression.NONE:
                raise RuntimeError(f"未対応の内部圧縮: {self.h['internal_compression']}")
            b = io.BytesIO(buf)
            n = read_varint(b)
            ents, last = [], 0
            for _ in range(n):
                last += read_varint(b)
                ents.append(Entry(last, 0, 0, 0))
            for e in ents:
                e.run_length = read_varint(b)
            for e in ents:
                e.length = read_varint(b)
            for i, e in enumerate(ents):
                t = read_varint(b)
                e.offset = ents[i - 1].offset + ents[i - 1].length if (i > 0 and t == 0) else t - 1
            self._dirs[key] = ents
        return self._dirs[key]

    def metadata(self):
        raw = self.get_bytes(self.h["metadata_offset"], self.h["metadata_length"])
        if self.h["internal_compression"] == Compression.GZIP:
            raw = gzip.decompress(raw)
        return json.loads(raw)

    def tile(self, z, x, y):
        """タイル1枚（展開済みの MVT のバイト列）。無ければ None"""
        tid = zxy_to_tileid(z, x, y)
        off, length = self.h["root_offset"], self.h["root_length"]
        for _ in range(4):
            res = find_tile(self._dir(off, length), tid)
            if not res:
                return None
            if res.run_length == 0:
                off, length = self.h["leaf_directory_offset"] + res.offset, res.length
                continue
            data = self.get_bytes(self.h["tile_data_offset"] + res.offset, res.length)
            tc = self.h["tile_compression"]
            if tc == Compression.GZIP:
                return gzip.decompress(data)
            if tc == Compression.NONE:
                return data
            raise RuntimeError(f"未対応のタイル圧縮: {tc}")
        return None


# ---- タイルの座標・復号 -------------------------------------------------------------------------
def lon_to_tx(lon, z):
    return int(math.floor((lon + 180.0) / 360.0 * (1 << z)))


def lat_to_ty(lat, z):
    r = math.radians(lat)
    return int(math.floor((1.0 - math.asinh(math.tan(r)) / math.pi) / 2.0 * (1 << z)))


def tile_bounds(z, x, y):
    n = 1 << z
    w, e = x / n * 360 - 180, (x + 1) / n * 360 - 180
    nn = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    ss = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n))))
    return w, ss, e, nn


def decode_tile(data, z, x, y, only=None):
    """MVT → {層名: [(shapely 経度緯度の図形, 属性), …]}。only に層名の集合を渡すと、その層だけ"""
    out = {}
    n = 1 << z
    dec = mapbox_vector_tile.decode(data, default_options={"y_coord_down": True})
    for name, layer in dec.items():
        if only is not None and name not in only:
            continue
        ext = layer.get("extent", 4096)

        def tr(arr, ext=ext):
            lon = (x + arr[:, 0] / ext) / n * 360.0 - 180.0
            lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + arr[:, 1] / ext) / n))))
            return np.column_stack([lon, lat])

        items = []
        for f in layer["features"]:
            g = shape(f["geometry"])
            if g.is_empty:
                continue
            g = shapely.transform(g, tr)
            if not g.is_valid:
                g = shapely.make_valid(g)
            items.append((g, f.get("properties") or {}))
        out[name] = items
    return out


# ---- 帯 -------------------------------------------------------------------------------------------
def disk(r, n=120):
    cx, cy = CENTER
    pts = [(cx + r * math.cos(2 * math.pi * k / n) / geo.COS, cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    return Polygon(pts)


def band_regions(bands):
    frame = box(*FRAME)
    out, prev = [], None
    for z, r, rmax, muni in bands:
        region = frame if r == 0 else disk(r).intersection(frame)
        if prev is not None:
            region = region.difference(prev)
        out.append(region)
        prev = disk(r).intersection(frame) if r else frame
    return out


def tiles_for(region, z):
    w, s, e, n = region.bounds
    x0, x1 = lon_to_tx(w, z), lon_to_tx(e, z)
    y0, y1 = lat_to_ty(n, z), lat_to_ty(s, z)
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            if box(*tile_bounds(z, x, y)).intersects(region):
                yield x, y


def parse_bands(spec):
    out = []
    default = {b[0]: b for b in BANDS}
    for tok in spec.split(","):
        z, r = tok.split(":")
        z, r = int(z), float(r)
        base = default.get(z, (z, r, 2, False))
        out.append((z, r, base[2], base[3]))
    return out


def open_reader(a):
    if a.file:
        return PMReader(file_source(a.file)), str(Path(a.file).resolve())
    return PMReader(http_source(a.url)), a.url


def _polys(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for gg in getattr(g, "geoms", []) for p in _polys(gg)]


def dissolve_lines(geoms):
    geoms = [g for g in geoms if g is not None and not g.is_empty]
    if not geoms:
        return None
    u = unary_union(geoms)
    return linemerge(u) if u.geom_type == "MultiLineString" else u


def coast_from_land(land, region):
    """陸の輪郭から海岸線を作る。帯の縁（他の帯との境）は除く"""
    if land is None or land.is_empty:
        return None
    edge = region.boundary.buffer(1e-4)
    return dissolve_lines([land.boundary.difference(edge)])


def fetch_tile(rd, cache, z, x, y, delay, local):
    cpath = cache / f"{z}-{x}-{y}.mvt" if cache else None
    if cpath is not None and cpath.exists():
        return (cpath.read_bytes() or None), False
    data = rd.tile(z, x, y)
    if cpath is not None:
        cpath.write_bytes(data or b"")
    if not local:
        time.sleep(delay)
    return data, True


# ---- probe ----------------------------------------------------------------------------------------
def cmd_probe(a):
    rd, src = open_reader(a)
    h = rd.h
    print(f"ソース: {src}")
    print(f"ズーム {h['min_zoom']}〜{h['max_zoom']}、範囲 経度{h['min_lon_e7'] / 1e7:.2f}〜{h['max_lon_e7'] / 1e7:.2f} "
          f"緯度{h['min_lat_e7'] / 1e7:.2f}〜{h['max_lat_e7'] / 1e7:.2f}、タイル圧縮 {h['tile_compression'].name}")
    try:
        layers = rd.metadata().get("vector_layers", [])
        print("メタデータの層:", ", ".join(f"{l['id']}(z{l.get('minzoom', '?')}-{l.get('maxzoom', '?')})" for l in layers))
    except Exception as e:  # noqa: BLE001
        print("(メタデータは読めず:", e, ")")
    lon, lat = a.lon, a.lat
    want = ("AdmArea", "Cstline", "WA", "AdmBdry", "RdCL", "RailCL")
    summary = {}
    for z in a.zooms:
        x, y = lon_to_tx(lon, z), lat_to_ty(lat, z)
        data = rd.tile(z, x, y)
        print(f"\n== z{z}/{x}/{y}  ({lon}, {lat}) を含むタイル")
        if data is None:
            print("   タイルなし")
            continue
        tarea = box(*tile_bounds(z, x, y)).area
        dec = decode_tile(data, z, x, y)
        summary[z] = {n: len(dec.get(n, [])) for n in want}
        for name, items in dec.items():
            gt = Counter(g.geom_type for g, _ in items)
            extra = ""
            if gt and all(t in ("Polygon", "MultiPolygon") for t in gt):
                cover = unary_union([g for g, _ in items]).area / tarea
                extra = f"  タイルの面積に対する被覆 {cover:.2f}"
            print(f" {name}: {len(items)}件  {dict(gt)}{extra}")
            keys = Counter(k for _, p in items for k in p)
            for k in ("vt_code", "vt_rdctg", "vt_rtcode", "vt_railstate"):
                if k in keys:
                    vals = Counter(str(p.get(k)) for _, p in items if k in p)
                    print(f"    {k}: " + ", ".join(f"{v}×{c}" for v, c in vals.most_common(12)))
            if keys:
                print(f"    属性キー: {', '.join(sorted(keys))}")
    print("\n== まとめ（件数。0 のところは、そのズームのタイルに入っていない）")
    print("  ズーム  " + "  ".join(f"{n:>8s}" for n in want))
    for z, row in summary.items():
        print(f"  z{z:<5d} " + "  ".join(f"{row[n]:8d}" for n in want))


# ---- fetch ----------------------------------------------------------------------------------------
def fill_from_a(region, a_dir, want_muni):
    """応急：data/a/ の陸・市区町村界から、region の分を取る。(land, muni) を返す（無ければ None）"""
    a_dir = Path(a_dir)
    land = muni = None
    got = _load(a_dir / "land.geojson")
    if got:
        land = unary_union([g if g.is_valid else shapely.make_valid(g) for g, _ in got]).intersection(region)
        if land.is_empty:
            land = None
    if want_muni:
        got = _load(a_dir / "muni_border.geojson")
        if got:
            m = unary_union([g for g, _ in got]).intersection(region).intersection(box(*KANTO7_BBOX))
            muni = None if m.is_empty else m
    return land, muni


def cmd_fetch(a):
    rd, src = open_reader(a)
    bands = parse_bands(a.bands) if a.bands else BANDS
    regions = band_regions(bands)
    cache = None if a.no_cache else RAW / ("tiles-" + hashlib.md5(src.encode("utf-8")).hexdigest()[:8])
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    h = rd.h
    notes = {}                                        # 帯ごとの「どう補ったか」
    for (z, r, road_max, want_muni), region in zip(bands, regions):
        if z > h["max_zoom"] or z < h["min_zoom"]:
            print(f"z{z}: このファイルのズーム範囲（{h['min_zoom']}〜{h['max_zoom']}）の外。飛ばす")
            continue
        tiles = list(tiles_for(region, z))
        print(f"\n帯 z{z}（東京駅から{r if r else '残り全部'}度）: タイル {len(tiles)}枚", flush=True)
        if a.max_tiles and len(tiles) > a.max_tiles:
            sys.exit(f"{len(tiles)}枚は --max-tiles {a.max_tiles} を超える。帯を絞るか上限を上げてください。")
        acc = {"land": [], "water": [], "covered": [], "coast": [], "pref_border": [], "muni_border": [], "rail": {}, "road": {}}
        t0, fetched = time.time(), 0
        for i, (x, y) in enumerate(tiles, 1):
            data, new = fetch_tile(rd, cache, z, x, y, a.delay, bool(a.file))
            fetched += new
            if i % 100 == 0 or i == len(tiles):
                print(f"  {i}/{len(tiles)}（{time.time() - t0:.0f}秒、新規取得 {fetched}）", flush=True)
            if not data:
                continue
            tb = box(*tile_bounds(z, x, y))
            inside = region.contains(tb)
            clip = (lambda g: g) if inside else (lambda g: g.intersection(region))
            # 線はタイルの縁で切る。タイルの縁のはみ出し（buffer）は、タイルごとに量子化がずれて二重線になるため
            lclip = (lambda g: g.intersection(tb)) if inside else (lambda g: g.intersection(region.intersection(tb)))
            acc["covered"].append(tb)
            for name, items in decode_tile(data, z, x, y).items():
                for g, p in items:
                    if name == "AdmArea":
                        acc["land"].append(clip(g))
                    elif name == "WA":
                        acc["water"].append(clip(g))
                    elif name == "Cstline":
                        acc["coast"].append(lclip(g))
                    elif name == "AdmBdry":
                        code = p.get("vt_code")
                        if code == PREF_CODE:
                            acc["pref_border"].append(lclip(g))
                        elif code == MUNI_CODE and want_muni:
                            acc["muni_border"].append(lclip(g))
                    elif name == "RailCL":
                        acc["rail"].setdefault(classify_rail(p), []).append(lclip(g))
                    elif name == "RdCL":
                        c = classify_road(p)
                        if c is not None and c <= road_max:
                            acc["road"].setdefault(c, []).append(lclip(g))
        d = RAW / "bands" / f"z{z}"
        print("  図形をまとめる…", flush=True)
        note = {}
        # -- 陸 --
        land = unary_union([g for g in acc["land"] if not g.is_empty]) if acc["land"] else None
        if land is not None and not land.is_empty:
            note["land"] = "AdmArea"
        else:
            land = None
            water = [g for g in acc["water"] if not g.is_empty]
            if water and acc["covered"]:
                tile_deg = 360.0 / (1 << z)
                wu = unary_union(water)
                keep = [p for p in _polys(wu) if p.area >= (tile_deg * WATER_MIN_TILE_FRAC) ** 2]
                wu = unary_union(keep) if keep else None
                cov = unary_union(acc["covered"]).intersection(region)
                land = cov.difference(wu) if wu is not None else cov
                note["land"] = f"WAから導出（水域{len(keep)}面）"
            if (land is None or land.is_empty) and not a.no_a_fill and (Path(a.a_dir or A_DIR) / "land.geojson").exists():
                land, _ = fill_from_a(region, a.a_dir or A_DIR, False)
                note["land"] = "手法Aの陸で補完（この帯のタイルに AdmArea も WA も無い）"
            if land is None or land.is_empty:
                note["land"] = "なし"
        save_features(d / "land.geojson", [(land, {})] if land is not None and not land.is_empty else [])
        # -- 海岸線 --
        coast = dissolve_lines(acc["coast"])
        if coast is not None:
            note["coast"] = "Cstline"
        else:
            coast = coast_from_land(land, region)
            note["coast"] = "陸の輪郭から導出" if coast is not None else "なし"
        save_features(d / "coast.geojson", [(coast, {})] if coast is not None else [])
        # -- 行政界・鉄道・道路 --
        g = dissolve_lines(acc["pref_border"])
        save_features(d / "pref_border.geojson", [(g, {})] if g is not None else [])
        note["pref_border"] = "AdmBdry" if g is not None else "なし"
        g = dissolve_lines(acc["muni_border"])
        if g is None and want_muni:
            note["muni_border"] = "なし（要補完）"
        else:
            note["muni_border"] = "AdmBdry" if g is not None else "（この帯では取らない）"
        save_features(d / "muni_border.geojson", [(g, {})] if g is not None else [])
        for nm in ("rail", "road"):
            items = []
            for cls, gs in sorted(acc[nm].items()):
                gg = dissolve_lines(gs)
                if gg is not None:
                    items.append((gg, {"cls": cls}))
            save_features(d / f"{nm}.geojson", items)
            note[nm] = f"等級{','.join(str(c) for c in sorted(acc[nm]))}" if items else "なし"
        notes[(z, r)] = (note, region, want_muni)
        print(f"  帯 z{z} を {d} に保存")

    # -- 市区町村界が取れなかった帯を、高いズームで補う --
    for (z, r), (note, region, want_muni) in notes.items():
        if not (want_muni and note["muni_border"] == "なし（要補完）"):
            continue
        zs = a.muni_zoom
        reg = region.intersection(box(*KANTO7_BBOX))
        if reg.is_empty:
            note["muni_border"] = "対象範囲なし"
            continue
        tiles = list(tiles_for(reg, zs))
        print(f"\n市区町村界の補完: 帯 z{z} は z{zs} のタイル {len(tiles)}枚から（1都6県の範囲）", flush=True)
        lines, t0 = [], time.time()
        for i, (x, y) in enumerate(tiles, 1):
            data, _ = fetch_tile(rd, cache, zs, x, y, a.delay, bool(a.file))
            if i % 100 == 0 or i == len(tiles):
                print(f"  {i}/{len(tiles)}（{time.time() - t0:.0f}秒）", flush=True)
            if not data:
                continue
            clipper = box(*tile_bounds(zs, x, y)).intersection(reg)
            for g, p in decode_tile(data, zs, x, y, only={"AdmBdry"}).get("AdmBdry", []):
                if p.get("vt_code") == MUNI_CODE:
                    lines.append(g.intersection(clipper))
        g = dissolve_lines(lines)
        if g is None and not a.no_a_fill and (Path(a.a_dir or A_DIR) / "muni_border.geojson").exists():
            _, g = fill_from_a(region, a.a_dir or A_DIR, True)
            note["muni_border"] = "手法Aの市区町村界で補完" if g is not None else "なし"
        else:
            note["muni_border"] = f"z{zs}のAdmBdryで補完" if g is not None else "なし"
        save_features(RAW / "bands" / f"z{z}" / "muni_border.geojson", [(g, {})] if g is not None else [])

    (RAW / "bands").mkdir(parents=True, exist_ok=True)
    (RAW / "bands" / "notes.json").write_text(
        json.dumps({f"z{z}": n for (z, r), (n, _, _) in notes.items()}, ensure_ascii=False, indent=1), encoding="utf-8")
    cmd_merge(a)


# ---- merge / report -----------------------------------------------------------------------------
def _band_dirs():
    return sorted((RAW / "bands").glob("z*"), key=lambda p: -int(p.name[1:]))


def cmd_report(a=None):
    bands = _band_dirs()
    if not bands:
        sys.exit("取得済みの帯がありません。先に python3 b.py fetch を実行してください。")
    notes = {}
    if (RAW / "bands" / "notes.json").exists():
        notes = json.loads((RAW / "bands" / "notes.json").read_text(encoding="utf-8"))
    print("\n帯ごとの報告（件数。0 は、その帯でその層が取れていない）")
    print(f"  {'帯':5s} " + " ".join(f"{n:>12s}" for n in NAMES))
    bad = []
    for b in bands:
        row = []
        for nm in NAMES:
            got = _load(b / f"{nm}.geojson") or []
            row.append(len(got))
            if not got and nm in ("land", "coast", "rail", "road"):
                bad.append(f"{b.name} の {nm}")
        print(f"  {b.name:5s} " + " ".join(f"{v:12d}" for v in row))
        n = notes.get(b.name)
        if n:
            print("        " + "、".join(f"{k}={v}" for k, v in n.items()))
    if bad:
        print("\n  ※取れていない層：" + "、".join(bad) + "。ドーナツ状に抜けて見える原因になる。")
        print("    b.py fill-gaps（応急）か、b.py probe で、その帯のズームのタイルの中身を確かめてください。")
    else:
        print("\n  どの帯にも、陸・海岸線・鉄道・道路があります。")


def cmd_merge(a):
    """data/raw/b/bands/z*/ の全部の帯を、data/b/ の中間形式にまとめる"""
    bands = _band_dirs()
    if not bands:
        sys.exit("取得済みの帯がありません。先に python3 b.py fetch を実行してください。")
    OUT.mkdir(parents=True, exist_ok=True)
    for nm in NAMES:
        items = []
        for b in bands:
            got = _load(b / f"{nm}.geojson")
            if got:
                items += got
        n = save_features(OUT / f"{nm}.geojson", items)
        print(f"  {nm}: {n}件")
    print(f"中間形式を {OUT} に書きました（帯: {', '.join(b.name for b in bands)}）。次は python3 build.py --source b")
    cmd_report()


# ---- fill-gaps（応急処置）------------------------------------------------------------------------
def cmd_fill_gaps(a):
    """既にある data/b/ の、帯ごとの抜けを data/a/ で埋める。
    抜けの判定：帯の範囲の中に、陸・海岸線・市区町村界が1つも無い。
    元のファイルは *.orig.geojson に残す。もう一度実行しても、二重には足さない（*.orig.geojson から作り直す）。"""
    bands = parse_bands(a.bands) if a.bands else BANDS
    regions = band_regions(bands)
    a_dir = Path(a.a_dir or A_DIR)
    if not (a_dir / "land.geojson").exists():
        sys.exit(f"{a_dir / 'land.geojson'} がありません。先に python3 a.py all を実行してください。")

    def src(nm):
        orig = OUT / f"{nm}.orig.geojson"
        cur = OUT / f"{nm}.geojson"
        if not orig.exists() and cur.exists():
            orig.write_bytes(cur.read_bytes())
        return _load(orig) or []

    land, coast, muni = src("land"), src("coast"), src("muni_border")

    def has(items, region, kind):
        """帯の範囲に、図形が実際にあるか。縁で触れているだけ（面積・長さがほぼ0）は、無いとみなす"""
        for g, _ in items:
            if not g.is_valid:
                g = shapely.make_valid(g)
            i = g.intersection(region)
            if (i.area > 1e-6) if kind == "area" else (i.length > 1e-3):
                return True
        return False

    add_land, add_coast, add_muni = [], [], []
    for (z, r, rm, want_muni), region in zip(bands, regions):
        fills = []
        if not has(land, region, "area"):
            lg, _ = fill_from_a(region, a_dir, False)
            if lg is not None:
                add_land.append((lg, {}))
                fills.append("陸")
                if not has(coast, region, "line"):
                    c = coast_from_land(lg, region)
                    if c is not None:
                        add_coast.append((c, {}))
                        fills.append("海岸線")
        if want_muni and not has(muni, region, "line"):
            _, mg = fill_from_a(region, a_dir, True)
            if mg is not None:
                add_muni.append((mg, {}))
                fills.append("市区町村界")
        print(f"  帯 z{z}（〜{r if r else '残り'}度）: " + ("、".join(fills) + " を手法Aで補った" if fills else "抜けなし"))
    save_features(OUT / "land.geojson", land + add_land)
    save_features(OUT / "coast.geojson", coast + add_coast)
    save_features(OUT / "muni_border.geojson", muni + add_muni)
    print("data/b/ を更新しました。次は python3 build.py --source b")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["probe", "fetch", "merge", "report", "fill-gaps"])
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--file", help="ダウンロード済みの .pmtiles（指定するとネットに出ない）")
    ap.add_argument("--bands", help='帯の指定 "ズーム:半径,…"（例 "14:0.35,12:1.0"）。0 は残り全部')
    ap.add_argument("--delay", type=float, default=0.05, help="タイル1枚ごとの待ち（秒）")
    ap.add_argument("--max-tiles", type=int, default=0, help="1つの帯のタイル数の上限（0=無制限）")
    ap.add_argument("--no-cache", action="store_true", help="タイルを手元に保存しない")
    ap.add_argument("--muni-zoom", type=int, default=MUNI_ZOOM, help="市区町村界が取れない帯を補うズーム")
    ap.add_argument("--a-dir", help="手法Aの中間形式のフォルダ（既定 data/a）。補完に使う")
    ap.add_argument("--no-a-fill", action="store_true", help="タイルから取れないとき、手法Aで補わない")
    ap.add_argument("--lon", type=float, default=CENTER[0])
    ap.add_argument("--lat", type=float, default=CENTER[1])
    ap.add_argument("--zooms", type=lambda s: [int(v) for v in s.split(",")], default=[6, 8, 10, 11, 12, 14],
                    help="probe で見るズーム")
    ap.add_argument("--data-root", help="data フォルダの場所（既定 svgkit/data）")
    a = ap.parse_args()
    if a.data_root:
        global RAW, OUT, A_DIR
        RAW, OUT, A_DIR = Path(a.data_root) / "raw" / "b", Path(a.data_root) / "b", Path(a.data_root) / "a"
    {"probe": cmd_probe, "fetch": cmd_fetch, "merge": cmd_merge, "report": lambda a: cmd_report(a),
     "fill-gaps": cmd_fill_gaps}[a.cmd](a)


if __name__ == "__main__":
    main()

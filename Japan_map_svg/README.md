# svgkit：地図素材SVGの書き出し道具（手法A・手法B）

東京事変マップの背景（海・陸・海岸線・都県界・市区町村界・鉄道・道路・県名・主要都市）を、**日本・関東・東京の3つの窓**と、**中心ほど細かい親の1枚**のSVGに書き出す。元データの取り方が違う2つの手法があり、書き出し側は共通。

- 作成日：2026-12-20
- 状態
  - **手法A：実データで動作確認済み**（このリポジトリの作業環境で、取得から全部の窓の書き出し、描画まで）。
  - **手法B：偽のPMTilesで往復検証済み。本物の国土地理院タイルでは未検証。** 作業環境から `cyberjapandata.gsi.go.jp` に接続できなかったため。手元のPCで、先に `b.py probe` を実行して確かめてほしい（下の「手法Bを初めて動かすとき」）。
- 既存の `svg/`（`wikidot/tools/build_svg.py` の出力）はそのまま。座標が違う別の系統なので、混ぜない（変換は `lib/geo.py`）。

## 全体の流れ

```
手法A  a.py fetch → a.py prepare ─┐
                                    ├→  data/<a|b>/*.geojson  →  build.py  →  out/<a|b>/<窓>/*.svg
手法B  b.py probe → b.py fetch   ─┘     （中間形式）
```

- 取得側（`a.py`、`b.py`）は、元データを **中間形式**（経度緯度のGeoJSON）に直すだけ。
- 書き出し側（`build.py`）は、中間形式だけを読む。**手法Aの出力とBの出力は、同じ座標・同じ層・同じ見た目**で、`--source a|b` を変えるだけで比べられる。
- 別の元データ（OSM、国土数値情報の鉄道など）を足すときも、中間形式を書けばよい（「中間形式」の節）。

## 環境

Python 3.9 以上（検証は 3.13）。

```bash
# Mac / Linux
cd tokyo-incident-map/svgkit
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt          # 手法Aと書き出し（shapely, numpy）
pip install -r requirements-b.txt        # 手法Bも使うとき（+ pmtiles, mapbox-vector-tile）
```

```powershell
# Windows（PowerShell）。python3 は python に読み替える
cd tokyo-incident-map\svgkit
python -m venv .venv ; .venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install -r requirements-b.txt
```

検証したバージョン：shapely 2.2、numpy 2.5、pmtiles 3.8、mapbox-vector-tile 2.3。shapely は **2.0 以上が必須**（`clip_by_rect` などを使う）。

## 手法A：公開データ（取得から書き出しまで、約10秒＋ダウンロード）

```bash
python3 a.py all                 # 取得（約100MB）と中間形式への変換
python3 build.py --source a      # 全部の窓を out/a/ に
python3 build.py --source a --window master        # 親だけ
```

使うもの（GitHub の raw のみ。許可されたネットワークだけの環境でも取れる）

| 層 | 元データ |
| --- | --- |
| 陸・海岸線・都県界 | 地球地図日本（国土地理院）。`dataofjapan/land` の `japan.geojson` |
| 鉄道・道路 | Natural Earth 10m（パブリックドメイン）。等級は `a.py` 冒頭の `RAIL_*`、`ROAD_*` |
| 市区町村界 | 国土数値情報（行政区域）2021年1月版を、スマートニュース メディア研究所が簡略化（1％）したもの。1都6県 |

**限界**：細かさは元データで決まる。海岸線・県境は東京付近で頂点間隔の中央値が約400m、市区町村界が約300m。鉄道・道路は縮尺1:1000万のデータなので、東京周辺には高速道路・主要国道が十数本、鉄道が十数本しかない（環七・環八などの幹線街路は入っていない）。

## 手法B：国土地理院最適化ベクトルタイル（手元のPCで）

インタラクティブ版（`index.html`、`app.js`、`map-style.js`）が表示に使っているのと同じデータ（`optimal_bvmap-v1.pmtiles`）から取る。**市区町村界、幹線街路、全路線の鉄道**が入る。

```bash
python3 b.py probe               # 1. まず中身を確かめる
python3 b.py fetch --bands 10:2.6   # 2. 小さく試す（関東の範囲、約280枚）
python3 build.py --source b --window kanto
python3 b.py fetch               # 3. 全部（約2,300枚。数十分〜）
python3 build.py --source b
```

### 手法Bを初めて動かすとき（本物のタイルでは未検証）

1. **`b.py probe`**：東京駅付近のタイルを、ズーム6・10・14で読み、層ごとの件数と、`vt_code`、`vt_rdctg`、`vt_rtcode`、`vt_railstate` の値の一覧を出す。確かめること
   - 層名が `AdmArea`、`Cstline`、`AdmBdry`、`RdCL`、`RailCL` か。
   - `vt_rdctg` の値が `高速自動車国道等`、`主要道路`、`国道`、`都道府県道`、`市区町村道等` か（違えば `b.py` の `ROAD_CLS` を直す）。
   - `AdmBdry` の `vt_code` に 1211（都道府県界）、1212（市区町村界）があるか。
   - `vt_rtcode` に `JR` があるか。
2. **小さく試す**：`--bands 10:2.6`（関東、約280枚）で取り、`build.py --source b --window kanto` の絵を見る。
3. 見るところ：都県界が**海岸線に沿って二重に出ていないか**（`AdmBdry` に海上の境が含まれる場合。出るなら `b.py` の `PREF_CODE` の扱いに、陸の外周を引く処理を足す）、鉄道が多すぎないか、道路の等級が妥当か。
4. 全部取る。国土地理院の試験公開データなので、`--delay`（既定0.05秒）をあけて取る。取得済みのタイルは `data/raw/b/tiles-*/` に残り、中断しても続きから。

**帯（band）**：東京駅からの距離で取るズームを変える（`b.py` の `BANDS`）。

| ズーム | 範囲 | タイル数 | 道路の最大等級 | 市区町村界 |
| --- | --- | --- | --- | --- |
| 14 | 東京駅から0.35度（約39km） | 約1,300 | 3（都道府県道まで） | あり |
| 12 | 〜1.0度 | 約600 | 2 | あり |
| 10 | 〜2.6度（関東全域） | 約280 | 2 | あり |
| 8 | 〜5.0度 | 約70 | 2 | なし |
| 6 | 日本全体の残り | 約40 | 1 | なし |

等級4（市区町村道など）は、東京の窓でも量が非常に多くなるため、既定では取らない。要るときは `BANDS` の最大等級を4にする（SVGは大きくなる）。

**国土地理院のデータを使うときの表示**：出典に「国土地理院最適化ベクトルタイルを加工して作成」と明記する（SVGの `<desc>` にも入る）。

## 窓と親

| 窓 | 範囲 | 細かさ | 市区町村界 | 道路 | 地名の階層 |
| --- | --- | --- | --- | --- | --- |
| `japan` | 経度122〜154.5、緯度24〜46 | 一律0.015度（約1.7km） | なし | 等級1 | 1 |
| `kanto` | 経度135.7〜142.9、緯度33.54〜39.36 | 一律0.003度（約330m） | 1都6県 | 等級1〜2 | 1〜3（3は非表示） |
| `tokyo` | 経度139.0〜140.2、緯度35.2〜36.0 | 一律0.0004度（約44m） | 全部 | 等級1〜3 | 1〜4 |
| `master` | 経度132.1〜146.5、緯度30.6〜42.3（既存の単体SVGと同じ範囲） | **段階的**：東京駅から0.3度まで0.0005度（約55m）、3度以遠で0.010度（約1.1km）、間は対数で連続 | 1都6県 | 等級1〜2、等級3は東京の窓の中だけ | 1〜4（3、4は非表示） |

- 窓の範囲・細かさ・載せる層は `config.py`。ここだけ直せば変わる。
- 親（`master`）は1枚で、中心ほど細かい。区切って別々に簡略化するのではなく、**頂点ごとに許容誤差を決める**ので、つなぎ目が出ない。

## 層

下から上の順。層のファイル名は `out/<手法>/<窓>/layers/NN-<層>.svg`。

| 層（`<g id>`） | 内容 |
| --- | --- |
| `sea` `land` `coast` | 海、陸、海岸線（陸と同じ形を線にしたもの） |
| `border-muni` `border-pref` | 市区町村界、都道府県界（破線） |
| `rail` | 鉄道。`.c1` 主要、`.c2` その他 |
| `road` | 道路。`.c1` 高速、`.c2` 国道・主要道路、`.c3` 都道府県道、`.c4` 市区町村道など |
| `prefs` | 県名 |
| `places-1`〜`places-4` | 地名（階層は `wikidot/tools/places.py` と同じ） |

- 線の太さ・色・文字の大きさは、SVG先頭の `<style>` の数字だけ。単位は座標。窓の幅を2400pxで描いたときの太さ（px）に、窓ごとの倍率（`config.py` の `px_mult`）を掛けてある。
- 層ごとのファイルは、既存の `svg/layers/` と同じく **CSS の `background` に data URI で入れられる形**（1行、単quote、`rgb()`、`#` `&` なし）。
- 地名・県名は、`wikidot/tools/` の `places.py` と `data.json` から読む。道具だけ別の場所に置いたときは、地名・県名は省略される（警告が出る）。

## 座標（WORLD座標）

どの窓も、同じ式で緯度経度から決める。窓は `viewBox` が違うだけ。

```
x = (経度 - 139.0) × cos(36°) × 1000
y = (36.0 - 緯度) × 1000          1単位 = 緯度0.001度 = 約111m
```

- 各SVGのルートに `data-geo-*` 属性として、原点・基準緯度・単位・窓の範囲を入れてある。ファイルを見ただけで緯度経度に戻せる。
- 現行（Wikidot版・既存の単体SVG）の座標とは、`lib/geo.py` の `lonlat_to_story()` で変換できる（既存の `svg/layers/14-places-1.svg` の「東京」の位置と一致することをテストで確認済み）。
- 座標の小数の桁数は窓ごと（`nd`）。`japan` は整数（約111m）、ほかは小数1桁（約11m）。

## 中間形式

`data/<手法>/` の GeoJSON（経度緯度）。**このファイルを書けば、別の元データも `build.py` に通せる。**

| ファイル | 中身 |
| --- | --- |
| `land.geojson` | 陸（Polygon / MultiPolygon）。切れ切れでもよい（build が合わせる） |
| `coast.geojson` | 海岸線（任意。無ければ陸の輪郭から作る） |
| `pref_border.geojson` | 都道府県界。県どうしの境だけ（海岸線を含めない） |
| `muni_border.geojson` | 市区町村界（同上） |
| `rail.geojson` | 鉄道。`properties.cls`：1 主要、2 その他 |
| `road.geojson` | 道路。`properties.cls`：1 高速、2 国道・主要道路、3 都道府県道、4 市区町村道など |

ファイルが無い層は作らない。

## 調整する場所

| 変えたいこと | 場所 |
| --- | --- |
| 窓の範囲、細かさ、載せる層・等級・範囲 | `config.py` |
| 親の細かさ（中心、近い範囲、遠い範囲、許容誤差） | `config.py` の `master` の `Graded(...)` |
| 線の太さ・色・文字 | `lib/svgw.py` の `style_rules()` |
| 手法Aの等級の決め方、市区町村界を取る県 | `a.py` 冒頭 |
| 手法Bの帯（ズームと半径）、等級の対応、鉄道の分け方 | `b.py` の `BANDS`、`ROAD_CLS`、`classify_rail()` |
| 層を非表示にする | `build.py --hide road` / `--show places-3` |

## テスト

```bash
python3 tests/test_core.py            # 座標・簡略化・SVGの書き出し（ネット不要）
python3 a.py all                      # （先に手法Aの中間形式を作る）
python3 tests/test_b_roundtrip.py     # 手法Bの往復検証：Aの中間形式 → 偽タイル → b.py → 元と同じ形になるか
```

往復検証で合格する項目：陸の面積（差0.005%）、都道府県界・市区町村界・鉄道・道路の長さ（差0.1%以内）。**本物のタイルの属性値や、行政界の持ち方（海上の境の有無など）までは確かめていない。**

## 既知の限界

- `land` と `coast` は同じパスが2回入っている（全体の約1/6のサイズ）。`<use>` で共有すれば減らせる。層ごとのファイルを独立して使うため、今は分けている。
- 地名・県名は重なり回避をしていない（階層で出し分けるだけ）。県名は `data.json` の7件のみ。
- 崩壊点・余災域・圏央道・瓦礫・拠点ラベル・出来事ラベルは、このキットには入れていない（既存の `wikidot/tools/build_svg.py` が出す）。必要なら、同じ座標（WORLD）に載せ替える。
- 手法Bで東京の窓（ズーム14）を全部取ると、図形のまとめ（`unary_union`）に時間とメモリがかかる可能性がある（本物では未測定）。
- Wikidot の `[[module CSS]]` に入れられる大きさの上限は未確認（`wikidot/README.md` と同じ）。大きい層（`border-muni`、`land`、`coast`、`road`）は、窓を狭める・`config.py` の細かさを粗くする・層を減らす、で小さくする。

## 出典・ライセンス

- 海岸線・都県界：地球地図日本（国土地理院）。`dataofjapan/land` 経由。
- 鉄道・道路（手法A）：Natural Earth（パブリックドメイン）。
- 市区町村界（手法A）：国土数値情報（行政区域、国土交通省）を `smartnews-smri/japan-topography` が簡略化したもの。加工したことの明記が要る（`<desc>` に入れてある）。
- 手法B：国土地理院最適化ベクトルタイル（試験公開）を加工して作成。国土地理院の利用規約に従う。
- 本リポジトリの内容は CC BY-SA 3.0（ルートの README）。法的な助言ではない。

## ファイル

```
svgkit/
  README.md  requirements.txt  requirements-b.txt  .gitignore
  config.py        窓・層の設定
  a.py             手法A：fetch / prepare
  b.py             手法B：probe / fetch / merge
  build.py         中間形式 → SVG（共通）
  lib/geo.py       WORLD座標、現行座標との変換
  lib/lod.py       中心から段階的に変わる簡略化
  lib/svgw.py      パス・層・スタイル・文書の書き出し
  lib/dataset.py   中間形式の読み書き
  tests/           test_core.py  test_b_roundtrip.py  make_fixture.py
  data/            （作業用。コミットしない）  data/raw/  data/a/  data/b/
  out/             出力（out/a/ は手法Aの出力例）
```

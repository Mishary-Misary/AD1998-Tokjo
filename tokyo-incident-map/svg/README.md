# 東京事変 災害拡散マップ（単体SVG）

地図だけを、層ごとにグループ分けした1枚の SVG にしたもの。Wikidot 版（[`../wikidot/`](../wikidot/README.md)）は背景を画像として埋め込むので、線の太さや層の表示を後から変えられない。こちらはどちらも SVG の中で直せる。

- 作成日：2026-12-20
- ファイル：[`tokyo-incident-map.svg`](tokyo-incident-map.svg)（約116KB）
- 状態：**Chromium と rsvg-convert で描画を確認済み。Inkscape、Illustrator、Wikidot は未確認**

## 入っているもの

座標は0〜3750の正方形。物語の地図（経度136.9〜141.7、緯度34.5〜38.4）は625〜3125に入り、その四方25%が背景の余白（経度135.7〜142.9、緯度33.5〜39.4）。

| 層（`<g id>`） | 内容 | 既定 |
| --- | --- | --- |
| `sea` `land` `coast` `border` | 海、陸、海岸線、都県界（地球地図日本を簡略化） | 表示 |
| `rail` | 幹線鉄道96本（Natural Earth 10m を簡略化。路線名なし） | 表示 |
| `road` | 高速道路・主要国道96本（同上） | 表示 |
| `zone-fill` `zone-outer` `zone-ring` | 余災域の面、外周（破線）、圏央道の環 | 表示 |
| `rubble` | 瓦礫の山 | 表示 |
| `melt` | 融解域（最も広がる章の形） | **非表示** |
| `dots` | 崩壊事象の2,624点（模式）。時間帯ごとのグループ `dots-d0a`…`dots-d9`、`dots-x3`〜`x5` | 表示 |
| `markers` | 拠点・企業都市・瓦礫の山などの地点ラベル | 表示 |
| `events` | 章ごとの出来事ラベル（19件） | **非表示** |
| `places-1` `places-2` | 県庁所在地・主要都市の地名 | 表示 |
| `places-3` `places-4` | 市町・東京や横浜の駅名など（計90件ほど） | **非表示** |
| `prefs` | 県名 | 表示 |

章ごとの状態（どの章で何を見せるか）はない。全期間を重ねた1枚の絵。

## 線の太さ・色・表示を変える

- 線の太さ・色・不透明度・文字の大きさは、先頭の `<style>` の数字だけ。例：`#road path{… stroke-width:2.4 …}` の `2.4` を変える。単位は座標（全体が3750）。
- 層を消すには、その `<g id="…">` に `display="none"` を付ける（Inkscape ならレイヤーの目のアイコン）。消えている層は `display="none"` を外す。
- 作り直すときに既定を変えるには `--hide road,rail`、`--show melt,places-3` を使う。

## 作り直し方

`tokyo-incident-map/` で実行する（依存: shapely）。

```
curl -o /tmp/japan.geojson https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson
python3 -I wikidot/tools/build_svg.py /tmp/japan.geojson                       # svg/tokyo-incident-map.svg
python3 -I wikidot/tools/build_svg.py /tmp/japan.geojson out.svg --show melt,events,places-3,places-4
```

点・融解域・地点は `wikidot/tools/data.json`、線は `wikidot/tools/net.json`、地名は `wikidot/tools/places.py` から取る（Wikidot 版と同じデータ）。

## 注意

- 点の数と位置は**模式値・仮案**（Wikidot 版と同じ）。設定の確定値として引用しない。
- 点は長さ0.1の線を丸い線端で描いている。ソフトによっては点が消えることがあれば、`dots_d()` の `h.1` を大きくする。
- 文字はフォント指定（Noto Sans JP、ヒラギノ、游ゴシック）のまま。ない環境では代わりのフォントになる。
- 地名・地点のラベルは重なり回避をしていない（全部を重ねた絵のため）。重なるときは階層の層を消す。
- Wikidot に出す方法は未確認：本文だけでは SVG をそのまま埋め込めない。ファイルとして上げて `[[image]]` で出せるか、SVG の上げ下げができるかは試験ページで試す。層ごとに別ファイルにして重ねれば表示の切替はできるが、線の太さは作り直しになる。

## 出典

- 海岸線・都県界：地球地図日本（国土地理院）。[dataofjapan/land](https://github.com/dataofjapan/land) 経由。
- 鉄道・道路：[Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン）。

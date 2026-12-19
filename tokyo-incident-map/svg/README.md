# 東京事変 災害拡散マップ（単体SVG）

地図だけを、層ごとにグループ分けした SVG にしたもの。Wikidot に自分で組むときの**素材**（`background` などに使う）。Wikidot 版（[`../wikidot/`](../wikidot/README.md)）は背景を画像として埋め込んでいて、線の太さや層の表示は後から変えられない。こちらは SVG の中で直せ、層ごとに別ファイルにもなっている。範囲はWikidot版より広く、引いても切れない。

- 作成日：2026-12-20
- 全部入り：[`tokyo-incident-map.svg`](tokyo-incident-map.svg)（約165KB。層ごとのグループ、改行あり）
- 層ごと：[`layers/`](layers/)（`00-sea.svg`〜`18-prefs.svg` の19枚。1行。同じ viewBox なので同じ大きさで重ねられる）
- 状態：**Chromium と rsvg-convert で描画を確認済み。層ごとのファイルを CSS の `background` に重ねる形も Chromium で確認済み。Inkscape、Illustrator、実際の Wikidot は未確認**

## 入っているもの

座標は0〜7500の正方形。物語の地図（経度136.9〜141.7、緯度34.5〜38.4）は2500〜5000に入り、その四方に100%ずつ足した範囲を描く（経度132.1〜146.5、緯度30.6〜42.3。西は岡山・松江、北は函館、南は伊豆諸島の南まで）。単位あたりの縮尺は Wikidot 版と同じ（物語の地図の幅が2500）なので、線の太さの数字はそのまま比べられる。Wikidot 版の座標に合わせるなら、すべて 2500 を引けば物語の地図が0〜2500になる。

| 層（`<g id>`） | 内容 | 既定 |
| --- | --- | --- |
| `sea` `land` `coast` `border` | 海、陸、海岸線、都県界（地球地図日本を簡略化） | 表示 |
| `rail` | 幹線鉄道130本（Natural Earth 10m を簡略化。路線名なし） | 表示 |
| `road` | 高速道路・主要国道163本（同上） | 表示 |
| `zone-fill` `zone-outer` `zone-ring` | 余災域の面、外周（破線）、圏央道の環 | 表示 |
| `rubble` | 瓦礫の山 | 表示 |
| `melt` | 融解域（最も広がる章の形） | **非表示** |
| `dots` | 崩壊事象の2,624点（模式）。時間帯ごとのグループ `dots-d0a`…`dots-d9`、`dots-x3`〜`x5` | 表示 |
| `markers` | 拠点・企業都市・瓦礫の山などの地点ラベル | 表示 |
| `events` | 章ごとの出来事ラベル（19件） | **非表示** |
| `places-1` `places-2` | 県庁所在地・主要都市の地名（広い範囲の大阪・京都・盛岡・青森・函館なども） | 表示 |
| `places-3` `places-4` | 市町・東京や横浜の駅名など | **非表示** |
| `prefs` | 県名 | 表示 |

章ごとの状態（どの章で何を見せるか）はない。全期間を重ねた1枚の絵。

## 線の太さ・色・表示を変える

- 線の太さ・色・不透明度・文字の大きさは、先頭の `<style>` の数字だけ。例：`#road path{… stroke-width:2.4 …}` の `2.4` を変える。単位は座標（全体が3750）。
- 層を消すには、その `<g id="…">` に `display="none"` を付ける（Inkscape ならレイヤーの目のアイコン）。消えている層は `display="none"` を外す。
- 層ごとのファイル（`layers/`）は、非表示の層も含め全部が見える状態で書いてある。使う層だけ選んで重ねる。
- 作り直すときに既定を変えるには `--hide road,rail`、`--show melt,places-3` を使う。

## Wikidot の `background` に使うとき

- `layers/` のファイルは、そのまま CSS の `url("data:image/svg+xml,…")` に入れられる形にしてある：1行、属性は単quote、色は `rgb()`、`&` なし、セレクタに `#` なし。入れるときは `%` → `%25`、`<` → `%3C`、`>` → `%3E`、`#` → `%23` に直す（本文に `#` は残っていない）。
- 層ごとに別の要素の背景にして、同じ大きさ（`background-size:100% 100%`）で重ねる。層の表示は要素の `opacity` や `display` で変えられる。**線の太さは、データURIに入れたあとは変えられない**ので、変えたいときは `<style>` の数字を直して作り直す（SVG を直接編集してよい）。
- 文字を含む層（`markers`、`events`、`places-*`、`prefs`）は、背景として拡大するとぼやける・大きさが固定になる。カメラで拡大する使い方なら、文字は背景でなく HTML の文字で出すほうが向く（Wikidot 版はそうしている）。
- 全部入りの `tokyo-incident-map.svg` を背景にすると、層の表示は変えられない。

## 作り直し方

`tokyo-incident-map/` で実行する（依存: shapely）。

```
curl -o /tmp/japan.geojson https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson
python3 -I wikidot/tools/build_svg.py /tmp/japan.geojson svg/tokyo-incident-map.svg --split svg/layers   # 全部入りと層ごと
python3 -I wikidot/tools/build_svg.py /tmp/japan.geojson out.svg --show melt,events,places-3,places-4
```

点・融解域・地点は `wikidot/tools/data.json`、線は `wikidot/tools/net_wide.json`（Natural Earth から、物語の地図の四方に100%の範囲で取り出したもの。`python3 -I wikidot/tools/extract_net.py <railroads.geojson> <roads.geojson> 1.0 net_wide.json`）、地名は `wikidot/tools/places.py`（`PLACES_FAR` が広い範囲用）から取る。

## 注意

- 点の数と位置は**模式値・仮案**（Wikidot 版と同じ）。設定の確定値として引用しない。
- 点は長さ0.1の線を丸い線端で描いている。ソフトによっては点が消えることがあれば、`dots_d()` の `h.1` を大きくする。
- 広い範囲に広げたので、範囲の西と南の端では、島や半島の先が切れて見える（海岸線は範囲で切っている）。
- 文字はフォント指定（Noto Sans JP、ヒラギノ、游ゴシック）のまま。ない環境では代わりのフォントになる。
- 地名・地点のラベルは重なり回避をしていない（全部を重ねた絵のため）。重なるときは階層の層を消す。
- Wikidot の `[[module CSS]]` に大きなデータURIを入れて通るか、1枚あたりの大きさの上限は未確認（Wikidot 版は1枚が最大約26KB）。`layers/` の `01-land`、`02-coast`、`03-border`（各約30KB）、`11-dots`（約40KB）が大きい。通らなければ、範囲を狭める・簡略化を強める（`basemap.py` の `tolerance`）・層を減らす。

## 出典

- 海岸線・都県界：地球地図日本（国土地理院）。[dataofjapan/land](https://github.com/dataofjapan/land) 経由。
- 鉄道・道路：[Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン）。

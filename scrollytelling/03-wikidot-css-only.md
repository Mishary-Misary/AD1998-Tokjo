# Wikidot・CSSだけでスクロールテリングを作る

JavaScript も `[[html]]` も使わず、`[[module CSS]]` と `[[div]]` だけで作る。

- 見本：[examples/wikidot-minimal.txt](examples/wikidot-minimal.txt)（貼り付け用。4章）
- 実作品：[東京事変のCSS版](../tokyo-incident-map/wikidot/tokyo-incident-map.wikidot.txt)（25章。解説は [CSS-GUIDE.md](../tokyo-incident-map/wikidot/CSS-GUIDE.md)）

> Chromium の簡易変換で確かめた。**本物の Wikidot、Safari、Firefox、実機は未確認。**

## 1. Wikidot の制約

1. CSS は `[[module CSS]]` と `[[/module]]` の間に書く（[公式](https://www.wikidot.com/doc-modules:css-module)）。
2. `&` を書かない。`&amp;` に変わって CSS が壊れる。コメントにも書かない。
3. `!important` は使わない（このリポジトリの方針）。強くしたい時は、ID やクラスを重ねる。
4. テーマの CSS が先にある。Sigma-9 の `#page-content div{max-width:100%}` は、舞台より大きい地図を潰す。`#page-content .mini-map{max-width:none}` で打ち消す。
5. SCP-JP では、レート、広告、上部バー、フッター、ライセンス、ログインを隠さない。投稿前に最新の決まりを確認する。
6. 空の `[[div]]` の扱いは未確認。見本は空の要素を使わず、進行バーは舞台の `::before` と `::after` で描く。

## 2. 見本の構造

```
mini-root                 幅を測る入れ物（コンテナクエリ）
└ mini-story              進み具合を測る箱
  ├ mini-stage            画面に固定する舞台
  │ └ mini-world          舞台の中心に置く正方形
  │   └ mini-map          位置と大きさがカメラ。地図は背景の SVG
  │     └ mini-m0〜m3     章ごとの地点
  └ mini-ch × 4           章の本文
mini-credit               出典とライセンス
```

CSS は2段に分ける。

1. **基本形**：非対応ブラウザ、「視差効果を減らす」、高さ480px未満はこれ。静止した地図に全地点が出て、本文が順に並ぶ。
2. **動き**：`@media` と `@supports` の中だけに書く。内容を隠す指定もここに置く。

```css
@media (prefers-reduced-motion:no-preference) and (min-height:480px){
@supports (animation-timeline:view()) and (animation-range:contain){
  /* 固定と、スクロール連動 */
}}
```

## 3. 進み具合と章の対応

```css
.mini-story{view-timeline:--mini block}
.mini-map{animation:mini-cam 1ms linear both; animation-timeline:--mini; animation-range:contain 0% contain 100%}
```

実際の見本は、`animation-timeline` が消えないように個別のプロパティで書いている。

狭い画面では、舞台が上の55svh、本文の章が45svhずつ。章の数を N とすると、章 i は進み具合 **i ÷ (N−1)** で舞台のすぐ下に来る。広い画面（章が100svh、地図と左右に並ぶ）でも同じ式になる。

本文が長くて章が45svhを超えると（読者が文字を大きくした場合も含む）、地図と本文の章がずれる。文章は読めるが、対応は合わなくなる。1章の文章は、見本くらい（100字前後）に抑える。章の番号を確実に合わせたい場合は、JavaScript の使える [04](04-html-js.md) で作る。

## 4. カメラと地点

正方形の地図の中の位置を 0〜1 で表し、見たい点を (px, py)、倍率を s とすると、

```
left = (0.5 − s × px) × 100%
top  = (0.5 − s × py) × 100%
width = height = s × 100%
```

`scale` を使わないのは、拡大した線と文字がぼけたため（Chromium で確認）。地点は地図の中に % で置くので、倍率を変えても大きさは変わらない。

章の前後0.18章ぶんは止め、間だけ動かす。地点は章の位置の前後だけ見せる（移動中は出さない）。

```
python3 -I examples/tools/make_keyframes.py --box --name mini -- \
  "-66.89,47.25,4.6667;-78.21,61.25,4.6667;-1.50,18.98,1.38;-38.85,33.83,4.6667"
```

引数は章ごとの「x,y,倍率」で、`x = −s × (px − 0.5) × 100`（y も同じ）。出力の `mini-cam` と `mini-h0…` を CSS に貼る。

地図の SVG を差し替えるときは `examples/tools/make_map.py` の範囲と出典を直す。地点の位置は、同じファイルの `place(経度, 緯度)` で出せる。

### 地図の層

1枚の地図を大きく拡大すると、引いた図では線がつぶれ、寄った図では情報が足りない。そこで3枚に分け、`.mini-map` と、その `:before`、`:after` に敷く。

| 層 | 中身 | 出る章 |
| --- | --- | --- |
| `.mini-map` | 海、陸、海岸線、都県界、高速道路、JR | 全部 |
| `:before` | 幹線道路、JR以外の鉄道、区市町村界（都心の周りだけ） | 寄った章 |
| `:after` | 23区の範囲 | 引いた章 |

周りの地名（点なし）も同じで、近くの名前は寄った章、遠くの名前は引いた章に出す。河川は素材に含まれないので、載っていない。

素材は [svgkit](../Japan_map_svg/svgkit/) の出力と同じ座標系なので、`out/` を作り直したら `make_map.py` を実行し直せば反映される。3枚の `url("data:…")` は標準出力に出るので、順に CSS の3か所へ貼る。

## 5. 章を増やすとき

1. `[[div class="mini-ch"]]` を足す。
2. 地点の `mini-mN` を足し、`animation-name:mini-hN` を書く。
3. keyframes を作り直す。
4. 進行バーの区切り（`25%`）、`mini-bar` の始点、広い画面の `grid-row:1 / span 4` を章の数に合わせる。

## 6. 貼って確かめる

1. 練習用のページに、全文を貼って保存する。
2. スマホと PC で上から下まで見る。舞台が固定されるか、章ごとに地図が動くか、横にはみ出さないか。
3. 「視差効果を減らす」をオンにして、静止した地図と全文が読めることを確かめる。
4. 崩れたら、動きの `@supports` ブロックを外して、基本形から切り分ける。

手元では次で簡易確認できる。

```
python3 -I examples/tools/wikidot_to_html.py examples/wikidot-minimal.txt examples/01-css-only.html
```

## 7. つまずきやすい点

| 症状 | 確認すること |
| --- | --- |
| 動かない | ブラウザの対応（Chrome/Edge 115+、Safari 26+）。「視差効果を減らす」がオンでないか |
| 舞台が固定されない | 親のどこかに `overflow: hidden` や `auto` がないか。画面の高さが480px以上か |
| 地図が小さいまま | テーマの `max-width` に潰されていないか（§1の4） |
| 章と動きがずれる | 章の間に空行や余白が入っていないか。本文が章の高さを超えていないか |
| 左右に並ばない | 本文の幅が720px以上か。`@container` が通っているか（Wikidot では未確認） |

## 8. 未確認

- 本物の Wikidot で、`[[module CSS]]` の `view-timeline`、`@container`、データURIの SVG が通るか
- Safari、Firefox、実機
- ソースの大きさの上限（見本は約90KBで、大半が地図のデータURI。東京事変のCSS版は約165KB）
- 地図を大きくしたぶんの動きの重さ。CPUを4分の1に絞った画面なしの Chromium では、コマ間隔は中央値が約17msのまま、95%点が約19〜23msから約28〜33msに延びた

# Wikidot・CSSだけでスクロールテリングを作る

JavaScript も `[[html]]` も使わず、`[[module CSS]]` と `[[div]]` だけで作る。

- 見本：[examples/wikidot-minimal.txt](examples/wikidot-minimal.txt)（貼り付け用。3章・13段落。`examples/tools/make_story.py` の出力）
- 実作品：[東京事変のCSS版](../tokyo-incident-map/wikidot/tokyo-incident-map.wikidot.txt)（25章。解説は [CSS-GUIDE.md](../tokyo-incident-map/wikidot/CSS-GUIDE.md)）

> Chromium の簡易変換で確かめた。**本物の Wikidot、Safari、Firefox、実機は未確認。**

## 1. Wikidot の制約

1. CSS は `[[module CSS]]` と `[[/module]]` の間に書く（[公式](https://www.wikidot.com/doc-modules:css-module)）。
2. `&` を書かない。`&amp;` に変わって CSS が壊れる。コメントにも書かない。
3. `!important` は使わない（このリポジトリの方針）。強くしたい時は、ID やクラスを重ねる。
4. テーマの CSS が先にある。Sigma-9 の `#page-content div{max-width:100%}` は、舞台より大きい地図を潰す。`#page-content .t-map{max-width:none}` で打ち消す。カードの最大幅のような指定にも `#page-content` を付ける。
5. SCP-JP では、レート、広告、上部バー、フッター、ライセンス、ログインを隠さない。投稿前に最新の決まりを確認する。
6. 空の `[[div]]` の扱いは未確認。見本は空の要素を使わない（進行バーの区切りは、見えない文字を1つ入れる）。

## 2. 見本の構造

```
t-story                   幅を測る入れ物（コンテナクエリ）と色の変数
├ t-bar                   上に固定する帯（目次は [[collapsible]]）
├ t-cover                 表紙
├ t-head                  章扉（章ごと）
├ t-chapter               進み具合を測る箱。舞台と段落を同じグリッド枠に重ねる
│ ├ t-stage               画面全体に固定する舞台
│ │ └ t-world             被写体を置く点を中心にした正方形
│ │   └ t-map             位置と大きさがカメラ。地図は背景の SVG
│ │     └ t-m0, t-m1 …    段落ごとの地点（t-ms は止めた図の地点）
│ └ t-steps > t-step      段落のカード。1つが画面の高さぶん
└ t-end                   出典と区分、テキスト版
```

CSS は2段に分ける。

1. **基本形**：非対応ブラウザ、「視差効果を減らす」、高さ30rem未満はこれ。章ごとの止まった図の下に、本文が順に並ぶ。
2. **動き**：`@media` と `@supports` の中だけに書く。舞台の固定とカードの重ね方もここ。

```css
@media screen and (prefers-reduced-motion:no-preference) and (min-height:30rem){
@supports (animation-timeline:view()) and (animation-range:contain){
  /* 固定、重ね、スクロール連動 */
}}
```

負の余白は使わない。舞台と段落に `grid-area:1/1` を指定して重ねる。

## 3. 段落の切り替えと fly-to

章の箱（`.t-chapter`）に `view-timeline` を付け、舞台（`.t-stage`）のアニメーションで、進み具合を段落番号 `--step` にする。段落 i が画面いっぱいになるのは進み具合 i ÷ (N−1) で、番号は段落と段落の中間で切り替わる。

```css
.t-chapter{view-timeline:--ch block}
.t-stage{animation:c1-step 1ms linear both; animation-timeline:--ch; animation-range:contain 0% contain 100%}
@keyframes c1-step{0%,25%{--step:0} 25.01%,75%{--step:1} 75.01%,100%{--step:2}}

@container style(--step:1){
  .t-story .t-ch1 .t-map{left:-400%; top:-380%; width:900%; height:900%}
}
.t-map{transition:left 1s, top 1s, width 1s, height 1s}   /* 番号が変われば、時間で飛ぶ */
```

`--step` は `.t-stage` の中の要素からだけ参照できる（コンテナの style クエリ）。`@property` は使わない。

遠い移動では、途中で引く。`.t-world` に `@keyframes fly-…{50%{scale:.26}}` を段落ごとの名前で指定する。名前が変わるので、着くたびに再生し直される。引きは描画が重いので、近い移動には付けない。

スクロール量には比例しない。戻すと、前の段落へ同じように飛ぶ。

対応の目安：style クエリは Chrome 111、Safari 18、Firefox 151 以降、スクロール連動は Chrome・Edge 115、Safari 26 以降。**Wikidot が `@container style()` を通すかは未確認**で、実機の Safari、Firefox も確かめていない。通らない時は、地図が章の最初の位置から動かない。

段落のカードが画面より高くなると、地図と段落の対応がずれる。本文は80字までにする（`make_story.py` が超えると止まる）。

## 4. カメラと地点

地図の中の位置を 0〜1 で表し、見たい点を (px, py)、倍率を s とすると、

```
left = (0.5 − s × px) × 100%
top  = (0.5 − s × py) × 100%
width = height = s × 100%
```

`scale` を使わないのは、拡大した線と文字がぼけたため（Chromium で確認）。地点は地図の中に % で置くので、倍率を変えても大きさは変わらない。

被写体を画面のどこに置くかは、`.t-world` の `left` と `top` で決める。カメラの値は画面の幅ごとに変えなくてよい。

地図は、下地（海、陸、海岸線、都県界、高速道路、JR）を `.t-map`、寄った時の道路と区界を `:before`、23区の範囲を `:after` に敷く。下地の四辺は SVG の中でぼかす（CSS の `mask-image` は描画が重くなった）。素材は [svgkit](../Japan_map_svg/svgkit/) の出力から `make_map.py` で作る。河川は含まれない。

## 5. 段落や章を変えるとき

`make_story.py` の `CHAPTERS` を直す。段落は `story.js` の題で指定し、カメラ（経度、緯度、倍率）と地点を並べる。段落番号の keyframes、カメラ、引きの深さ、地点の位置、テキスト版は自動で作られる。`part` を指定すると、2文の出来事を2段落に分けられる。実行後、画面を見てラベルの重なりを確かめる。

## 6. 貼って確かめる

1. 練習用のページに、全文を貼って保存する。
2. スマホと PC で上から下まで見る。舞台が固定されるか、章ごとに地図が動くか、横にはみ出さないか。
3. 「視差効果を減らす」をオンにして、静止した図と全文が読めることを確かめる。目次の開閉とテキスト版も開く。
4. 崩れたら、動きの `@supports` ブロックを外して、基本形から切り分ける。

手元では次で簡易確認できる。

```
python3 -I examples/tools/wikidot_preview.py examples/wikidot-minimal.txt examples/01-css-only.html
```

## 7. つまずきやすい点

| 症状 | 確認すること |
| --- | --- |
| 動かない | ブラウザの対応（Chrome/Edge 115+、Safari 26+）。「視差効果を減らす」がオンでないか |
| 舞台が固定されない | 親のどこかに `overflow: hidden` や `auto` がないか。画面の高さが30rem以上か |
| 地図が小さいまま | テーマの `max-width` に潰されていないか（§1の4） |
| 段落と動きがずれる | カードが画面より高くなっていないか |
| カードが左に寄らない | 本文の列が840px以上か。`@container` が通っているか（Wikidot では未確認） |

## 8. 未確認

- 本物の Wikidot で、`[[module CSS]]` の `view-timeline`、`@container`、`@container style()`、データURIの SVG、`[[collapsible]]` の見た目が通るか
- Safari、Firefox、実機、読み上げソフト
- ソースの大きさの上限（見本は約110KBで、大半が地図のデータURI）
- 動きの重さ：CPUを4分の1に絞った画面なしの Chromium で、止めずにスクロールし続けた時のコマ間隔は、中央値約20ms、95%点約60ms（fly-to の飛行中が重い）

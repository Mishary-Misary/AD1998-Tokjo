# Wikidot・CSS完結でスクロールテリングを作る

JavaScript も `[[html]]` も使わず、Wikidot の `[[module CSS]]` と `[[div]]` だけで、スクロール連動の演出を作る手順。

- 最小例：[examples/wikidot-minimal.txt](examples/wikidot-minimal.txt)（そのままWikidotに貼れる）
- 実作品：[東京事変のCSS版](../tokyo-incident-map/wikidot/tokyo-incident-map.wikidot.txt)（25章。仕組みの詳細は [CSS-GUIDE.md](../tokyo-incident-map/wikidot/CSS-GUIDE.md)）

この文書は、最小例を読み解きながら、「自分の作品に応用する」ための手順を書く。

> **確かめた範囲**：最小例は、Chromium で、スマホ幅・章ごとのスクロール・「視差を減らす」設定で確かめた。**本物のWikidot、Safari、Firefox、実機は未確認。** 貼って確かめるまでは、動くとは言い切れない。

---

## 0. できること・できないこと

| できる | できない |
| --- | --- |
| 画面への貼り付け（`sticky`） | 条件分岐、計算、状態の記憶 |
| スクロール量に応じた、移動・拡大・色・出入り | クリックの結果に応じた表示（`:target` や `:checked` などの工夫で、ごく簡単なものだけ） |
| 章ごとの細かい easing | 実行時の衝突判定、データの読み込み |
| 縦長・横長で構図を変える（`@media`） | ライブラリ（地図タイルなど）の利用 |
| 対応していない環境で、静的な表示に落とす | 古い環境で、同じ動きを再現すること |

「決まった道筋を、スクロールで行き来する演出」に向く。道筋の途中で読者が選ぶものには向かない。

## 1. 前提：Wikidot の制約

東京事変を作った時に確認した（いずれも本物のWikidotでの最終確認は未了のものを含む）。

1. **CSSの書き方**：`[[module CSS]]` と `[[/module]]` の間に書く（[公式](https://www.wikidot.com/doc-modules:css-module)）。
2. **`&` を書かない**。`&` が `&amp;` に変わり、CSSが壊れる。コメントの中にも書かない。
3. **`!important` を書かない**（このリポジトリの方針。テーマとの衝突を、後から直しにくくするため）。強くしたい時は、**IDやクラスを重ねて**詳細度を上げる。
4. **折りたたみ・タブの入れ子はできない**。入れ子の外に出す。
5. SCP-JPの決まり：**レートモジュール、広告、上部バー、フッター、ライセンス、ログインを隠さない**。サイドバーを折りたたむのは可。公式の最新の決まりは、投稿前に必ず確認すること。
6. **テーマのCSSが先にある**。Sigma-9 の `#page-content div { max-width: 100% }` のような指定が、自作の幅指定を潰した（東京事変で実際に起きた）。IDで強めて上書きする。
7. ページの文字は `<p>` で包まれる。空の `[[div]]` の扱い、`[[div]]` の間に余計な要素が入るかは、**本物では未確認**。

## 2. 最小例の構造

ファイルは3つの層でできている。上から順に読むと理解しやすい。

```
[[module CSS]]
  A. 基本形（どの環境でもこの見た目になる）
  @media (prefers-reduced-motion:no-preference){
  @supports (animation-timeline:view()){
    B. 貼り付けと重ね（対応環境だけ）
    C. 動き（keyframes）
  }}
[[/module]]
[[div class="mini-story"]] … 舞台と、章のカード … [[/div]]
```

### A. 基本形

- `.mini-stage` は高さ60vhの通常の箱。`.mini-h0`（最初の見出し）だけを表示する。
- 章のカードは、ただ縦に並ぶ。
- つまり、**対応していないブラウザや、「視差を減らす」設定の読者には、静止した図と、時系列に並んだ文章**が出る。内容は全部読める。

### B. 貼り付けと重ね

```css
.mini-story{view-timeline:--mini block}
.mini-stage{position:sticky; top:0; height:100svh}
.mini-stage+.mini-ch{margin-top:-100svh}
.mini-ch{height:100svh; display:flex; align-items:flex-end}
```

- `.mini-story`（全体を包む箱）に `view-timeline` を付ける。これが「進行度を測る箱」になる。`--mini` は時間軸の名前。`block` は縦方向。
- `.mini-stage` は `sticky`。箱（`.mini-story`）の中にいる間だけ、画面に貼り付く。
- 舞台が画面1枚ぶんの高さを占めるので、最初の章を `margin-top:-100svh` で引き上げて、舞台に重ねる。
- 各章は高さ100svh。カードを**区画の下端**に置くと、スクロールで下から上がってくる。

### C. 動き

```css
.mini-world, .mini-dot, .mini-h, .mini-bar{
  animation-duration:1ms; animation-timing-function:linear; animation-fill-mode:both;
  animation-timeline:--mini; animation-range:contain 0% contain 100%}
.mini-world{animation-name:mini-cam}
```

| 宣言 | 意味 |
| --- | --- |
| `animation-timeline:--mini` | アニメーションの時計を、時間ではなく、`--mini` の進行度にする |
| `animation-range:contain 0% contain 100%` | 進行度0＝箱の上端が画面の上端に着いた時、1＝箱の下端が画面の下端に着いた時 |
| `animation-fill-mode:both` | 範囲の外でも、最初と最後の状態を保つ |
| `animation-duration:1ms` | スクロール連動では長さは使われない。慣習的に入れている。必須かは未確認 |
| `animation-timing-function:linear` | 全体は直線。easing は keyframe ごとに付ける（下記） |

アニメーションは、**要素ごとに別の `@keyframes`** を持ち、同じ時計（`--mini`）につなぐ。要素が増えても、時計は1つ。

## 3. 進行度と章の対応

箱 `.mini-story` の高さは N × 画面の高さ H。スクロールできる距離は (N−1) × H。

```
進行度   0        1/3      2/3       1
         章0      章1      章2       章3
   スクロール量 0     1H       2H        3H
```

- 章 i は、**進行度 i/(N−1)**、スクロール量 **i × H** の位置に止まる。
- 章の見出しの切り替えは、章と章の**中間**（(i+0.5)/(N−1)）。
- 検証：最小例（N=4）で、スクロール量が 1H, 2H, 3H のとき、進行バーの値は 0.333, 0.667, 1 になった（Chromium）。

### 止まる区間と動く区間

章の前後 0.18 章ぶんは止める。N=4 なら、1章は 100/3＝33.33% で、0.18章は 6%。章1は 27.33%〜39.33% で止まり、39.33%〜60.67% の間に、章2へ動く。

```css
@keyframes mini-cam{
  0%     {translate:0 0;     scale:1; animation-timing-function:cubic-bezier(.55,0,.2,1)}
  6%     {translate:0 0;     scale:1; animation-timing-function:cubic-bezier(.55,0,.2,1)}
  27.33% {translate:-12% 6%; scale:2; …}   /* ここまでがease-in-outで動く */
  39.33% {translate:-12% 6%; scale:2; …}   /* 27.33〜39.33は同じ値＝止まる */
  …}
```

- `animation-timing-function` を keyframe に書くと、**その keyframe から次の keyframe までの区間**の easing になる。
- 同じ値の keyframe を2つ並べると、その間が「止まる」区間になる。

## 4. 章を増やす・構図を変える

手計算は間違いやすいので、生成スクリプトを使う。

```
python3 -I examples/tools/make_keyframes.py "0,0,1;-12,6,2;14,-9,3;0,0,1"
```

- 引数は、章ごとの「x,y,scale」を `;` でつないだもの（x,y は舞台に対する%）。
- 出力の `@keyframes mini-cam` と `@keyframes mini-h0…` を、CSSの該当部分に置き換える。
- 章を増やしたら、次の3点も直す。
  1. `.mini-h0 … .mini-hN` の `animation-name` の行を足す
  2. 見出し（`mini-h` の `[[div]]`）を足す
  3. 章の `[[div class="mini-ch"]]` を足す（箱の高さは自動で増える）
- 最小例の手書きの keyframes と、スクリプトの出力が、同じ描画になることを確かめた（Chromiumで、11点のスクロール位置を比較。数値の表記が違うだけ）。

## 5. Wikidotに貼って確かめる手順

1. 自分用の下書き・練習用のページを作る（本番の記事ではなく）。
2. ページのソース編集で、[wikidot-minimal.txt](examples/wikidot-minimal.txt) の全文を貼って保存する。
3. スマホとPCの両方で、上から下までスクロールする。確かめる点：
   - 舞台が画面に貼り付くか（貼り付かなければ、テーマ側の `overflow` などを疑う）
   - 章ごとに、拡大・移動・見出しの切り替えが起こるか
   - 左右にずれていないか（横スクロールの有無）
4. ブラウザのOS設定で「視差を減らす」をオンにして、動かず、読めることを確かめる。
5. うまくいかない時は、`[[module CSS]]` の中を、A→B→C の順に少しずつ戻して、どの層で壊れるかを調べる。

ブラウザの手元確認用に、[examples/01-css-only.html](examples/01-css-only.html) を用意した（簡易な模擬変換。Wikidotの実際の挙動とは違う）。作り直すには、次を実行する。

```
python3 -I examples/tools/wikidot_to_html.py examples/wikidot-minimal.txt examples/01-css-only.html
```

## 6. つまずきやすい点

| 症状 | 確認すること |
| --- | --- |
| 動きが全く起きない | ブラウザが対応しているか（Chrome/Edge 115+、Safari 26+。Firefox は159から、との報道。[02](02-references.md) の E）。「視差を減らす」がオンになっていないか。 |
| 動きが一瞬で終わる | `animation-range` が `contain 0% contain 100%` になっているか。箱の高さが、N×画面の高さか。 |
| 章と動きがずれる | 箱の高さ、舞台の高さ、各章の高さが、すべて同じ単位（`svh`）か。章の間に余白（`margin`、`<br>`、空行）が入っていないか。 |
| 舞台が貼り付かない | 祖先に `overflow` があると `sticky` が効かない。テーマの指定も確認。 |
| 一部だけ動かない | その要素に `animation-name` と時計の指定があるか。**`animation` のショートハンドを後ろに書くと、時計の指定が消える**ので、個別のプロパティで書く。 |
| 幅が効かない | テーマの `max-width` に潰されている。IDで強める（`#page-content .クラス名{max-width:none}`）。 |
| 見出しが2つ重なる | 見出しの `opacity` の境界が、前後で重なっていないか。 |

## 7. もっと本格的にする（東京事変での拡張）

最小例の発想を、そのまま広げたのが東京事変のCSS版。対応は次のとおり。

| 最小例 | 東京事変のCSS版 | 役割 |
| --- | --- | --- |
| `.mini-story` | `.x-story` | 進行度を測る箱 |
| `.mini-stage` | `.x-stage` | 貼り付く舞台 |
| `.mini-world` の `translate`／`scale` | `.x-map` の `translate`／`scale: var(--z)`（`@property --z`） | カメラ |
| `.mini-dot` の逆スケール | ラベル `scale: calc(1/var(--z))` | 見かけの大きさを一定に |
| `.mini-h0…` の opacity 切替 | `.x-h`（25個の見出し）、`.x-k-h{i}` | 時刻・件数の表示 |
| `.mini-bar` | 件数バー、進行バー | 進行の表示 |
| 手書きの keyframes | `tools/build_wikidot.py` が生成 | 25章×多数の要素 |

追加の工夫（詳細は [CSS-GUIDE.md](../tokyo-incident-map/wikidot/CSS-GUIDE.md)）：

- 縦長用・横長用に、別々のカメラ（`@media (min-aspect-ratio:1/1)`）
- 地図の外側を150%に広げ、端を `mask-image` でぼかす
- 点を15枚のSVG（データURI）に分け、層ごとに出し入れする
- 地名の間引きを、ビルド時に計算して、章ごとのクラスに焼き込む
- Sigma-9 でページを画面幅いっぱいにする

## 8. 限界と、次の手

- **動きは新しいブラウザ向け**。非対応環境は、静的な図と、時系列の文章に落ちる。これを「許容できる」と決めた作品に向く。
- **ソースが大きくなる**。東京事変のCSS版は約165KB。Wikidot側のサイズ制限は未確認。分けて `[[include]]` する案はあるが、未検証。
- **操作を伴うもの**（章へのジャンプ、凡例の切り替えなど）は、CSSだけでは限られる。必要なら、[04（HTML）](04-html-js.md) で作る。
- 地図タイルのような、外部ライブラリが必要なものも、HTML版で作る。CSS版は、地図の絵をSVGにして背景にする（[svg/](../tokyo-incident-map/svg/)）。

## 9. 未確認のまとめ

- 本物のWikidotでの表示（貼り付け、空の `[[div]]`、`<p>` の混入、テーマとの衝突）
- Safari 26、Firefox 159、iPhone実機での動作
- `animation-duration:1ms` が今も必要か
- 長いソースの、Wikidot側の上限
- `@supports` を `animation-timeline` と `animation-range` の両方で確かめる書き方（Chrome の解説にある）への変更。最小例は前者だけを確かめている

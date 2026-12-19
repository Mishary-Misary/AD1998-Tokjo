# Wikidot版 CSS 解説書

[`tokyo-incident-map.wikidot.txt`](tokyo-incident-map.wikidot.txt) に入っている CSS が、何を、どういう理屈で、どう動かしているかの解説。読むのは、自分でこのページを直したい人、または一部を自分のページに流用したい人を想定している。

- 対象：2026-12-19 時点のソース（約165KB、うち `[[module CSS]]` が約135KB）
- 動作確認：Chromium 158 のプレビュー。**実際の Wikidot、Safari、Firefox は未確認**（確認事項は [README](README.md) の「実サイトで確かめること」）
- この文書の例は、実際の出力から抜いたもの。数字は作り直すと変わる

## 0. 先に結論：何をしているか

JavaScript なしで、スクロールに合わせて地図が動くページを作っている。仕掛けは3つだけ。

1. **固定された舞台（sticky）** に地図を置く。
2. 地図の中の部品（カメラ、点、融解域、ラベル、HUD）を、**スクロール量に連動するアニメーション**で動かす。進行度0〜1が、そのまま「章0〜24」に対応する。
3. 動かす値は**章ごとに決めたキーフレーム**で、生成スクリプトが全部書き出す。手で書いているのは、見た目の静的な部分（約15KB）だけ。

```
スクロール  ──────────────────────────────────────▶
進行度       0                                   1
章           0   1   2   3  …                    24
カメラ      [止]→[止]→[止]→ …   (止まる時間と動く時間が交互)
点の層      d0a が出る→ d0b が出る→ …
HUD         h0 → h1 → h2 → …   (章ごとのブロックを切り替え)
```

## 1. Wikidot で使える範囲

| 制約 | 本ページでの扱い |
| --- | --- |
| `[[html]]`、JavaScript、外部ファイルを使わない | 本文は `[[div]]`、`[[span]]`、`**太字**` だけ。CSS は `[[module CSS]]` 1つ |
| `[[module CSS]]` の中で `&` は `&amp;` に変わる | `&` を一切書かない（生成時に機械検査） |
| `!important` を使わない | 詳しさ（`#page-content` など）で勝つ |
| タブ・折りたたみは入れ子にできない | 使わない |
| 画像ファイルを上げなくてよいように | 背景画像は SVG の**データURI**（`url("data:image/svg+xml,…")`）を CSS に直接書く |
| テーマ側のCSSと名前がぶつかる | 自分のクラスはすべて `x-` で始める |

データURIの作り方は、`<` `>` `#` `%` だけを `%3C` `%3E` `%23` `%25` に直し、中の引用符は単quoteにする（`"` と `&` を入れない）。

## 2. ページの構造

ウィキテキストの入れ子（実物の骨組み）：

```
[[module CSS]] … 全部のCSS … [[/module]]
[[div class="x-root"]]                  ← 全体の入れ物。色と文字の変数をここで定義
  [[div class="x-intro"]] … 説明と凡例 … [[/div]]
  [[div class="x-story"]]               ← スクロールの進行度を測る範囲（高さ = 25章分）
    [[div class="x-stage"]]             ← 画面に貼り付く舞台（sticky、高さ100svh）
      x-pb                              ← 上端の進行バー
      [[div class="x-map"]]             ← カメラ。拡大・移動する箱（正方形）
        x-ext > x-base, x-net           ← 背景（海岸線）と鉄道・道路
        x-zf, x-meltw > x-melt, x-zr, x-rb   ← 余災域・融解域・圏央道・瓦礫
        x-d x-d-d0a … x-d-x5            ← 点の層（15枚）
        x-wv × 2                        ← 波の輪
        x-m … （193個）                ← ラベル付きの点（拠点・地名など）
      [[/div]]
      [[div class="x-hud"]] x-h × 25 [[/div]]   ← 画面上端の状況表示（章ごと1ブロック）
    [[/div]]
    [[div class="x-ch"]] x-card … [[/div]] × 25  ← 章ごとの区画（高さ100svh）。中にカード
  [[/div]]
  [[div class="x-outro"]] … 出典 … [[/div]]
[[/div]]
```

要点は2つ。

- **舞台（`x-stage`）と章の区画（`x-ch`）は兄弟**。章の区画が上へ流れていく間、舞台は画面に貼り付いたまま。
- 地図の中の部品は、**自分では動きを決めない**。「どの `@keyframes` をどの時刻に」だけを CSS で結びつけ、時刻はスクロール量が与える。

## 3. 核心：スクロールで動かす

### 3.1 進行度を測る範囲を作る

```css
.x-story{position:relative; view-timeline:--story block; background:var(--x-sea)}
```

`view-timeline` は「この箱が画面を通り過ぎる進行度」を、`--story` という名前の時間軸にする。`block` は縦方向。名前つきの時間軸は、その箱の**子孫**から参照できる（舞台も地図も子孫なので届く）。

### 3.2 動かしたい要素を、その時間軸につなぐ

```css
@supports (animation-timeline:view()){
  .x-k-d0a, .x-k-h0, … , .x-map, .x-v0, …{
    animation-duration:1ms;
    animation-timing-function:linear;
    animation-fill-mode:both;
    animation-timeline:--story;
    animation-range:contain 0% contain 100%;
  }
  .x-k-d0a{animation-name:x-k-d0a}   /* 要素ごとに keyframes の名前を結ぶ */
  …
}
```

- `animation-timeline:--story`：アニメーションの時計を、時間のかわりに `--story` の進行度にする。
- `animation-range:contain 0% contain 100%`：**進行度0＝`x-story` の上端が画面の上端に着いた時、1＝`x-story` の下端が画面の下端に着いた時**。`x-story` は画面より遥かに高いので、この範囲は「舞台が貼り付いている間」にぴったり重なる。
- `animation-fill-mode:both`：範囲の外（始まる前、終わった後）も、最初と最後の状態を保つ。
- `animation-duration:1ms`：スクロール連動では長さは使われない。以前の実装が長さを要求していた名残で、慣習的に入れている。**今の実装で必須かは未確認**（外しても動く可能性がある）。
- 全部を1つのセレクタにまとめて、同じ宣言を何百回も書かないようにしている。

`@supports (animation-timeline:view())` で囲っているので、対応していないブラウザでは**まるごと無視**される（§8）。

### 3.3 進行度と章の対応

章は25枚（N=25）。章 i は進行度 `i/24` の位置に止まる。

```
進行度       0      4.17%     8.33%   …
              章0     章1       章2
              └─ 1章 = 100/24 = 4.167% ─┘
```

画面の高さを H とすると、`x-story` の高さは 25×H、スクロールできる距離は 24×H。章 i のカードは、スクロール量が i×H の時に画面に着く。つまり**「i 画面ぶんスクロールした」＝「章 i」**。生成スクリプトの `p_of(i)`＝`i/(N-1)` がこれ。

### 3.4 舞台を画面に貼り付ける

```css
.x-stage{position:sticky; top:var(--x-top); height:100svh; overflow:clip; z-index:0}
.x-stage+.x-ch{margin-top:-100svh}      /* 最初の章の区画を舞台に重ねる */
.x-ch{position:relative; height:100svh; z-index:2; pointer-events:none}
.x-card{position:absolute; left:0; right:0; bottom:0; …; pointer-events:auto}
```

- `position:sticky` の舞台は、`x-story` の中にいる間だけ画面上端に貼り付く。
- 舞台が高さ100svhを取るので、最初の章を引き上げて重ねる（`margin-top:-100svh`）。これがないと、最初の章が舞台の下に出てしまう。
- 章の区画（`x-ch`）は高さ100svh。中のカードを**区画の下端**に置くので、スクロールするとカードが下から上がってきて、地図の上に重なる。
- `pointer-events:none`（区画）と `auto`（カード）：地図の上をなぞっても邪魔せず、カードの文字は選択・リンクできる。
- `svh`：スマホのアドレスバーが出入りしても動かない高さ。古い環境用に `vh` の行を前に置いてある。
- 注意：舞台の親のどこかに `overflow` があると sticky が効かない。**実サイトで未確認**。

## 4. 部品ごとの仕組み

### 4.1 カメラ（拡大と移動）

地図の箱 `x-map` の拡大率 `--z` と位置 `translate` を、章ごとのキーフレームで動かす。

```css
@property --z{syntax:"<number>"; inherits:true; initial-value:1}
.x-map{
  position:absolute; left:50%; top:50%;
  width:min(100%,125svh); aspect-ratio:1/1;
  margin:calc(min(100%,125svh) / -2) 0 0 calc(min(100%,125svh) / -2);
  transform-origin:50% 50%;
  scale:var(--z);
}
```

- **`@property` が要る理由**：普通のカスタムプロパティはアニメーションで補間されず、ぱっと切り替わる。`<number>` として登録すると、`--z:2.2` から `--z:6` へ滑らかに変わる。
- **`scale` と `translate` を個別プロパティで使う**：`transform` と違い、別々のキーフレームで動かせる。`translate` は `scale` より先に適用されるので、**画面上の距離そのもの**（箱の大きさに対する%）で指定できる。
- **箱の大きさ `min(100%,125svh)`**：幅いっぱい、ただし横長の画面では高さの1.25倍まで。正方形（`aspect-ratio:1/1`）で、画面の中心に置く（`left/top:50%` と負のマージン）。マージンの%は幅基準なので、`calc(… / -2)` で書く。
- **`@keyframes x-cam-tall`（縦長）と `x-cam-wide`（横長）**：画面の縦横比で切り替える。

```css
@media (prefers-reduced-motion:no-preference){
  .x-map{animation-name:x-cam-tall}
  @keyframes x-cam-tall{
    0%    {--z:6.00; translate:-55.6% -146.0%}
    0.75% {--z:6.00; translate:-55.6% -146.0%; animation-timing-function:cubic-bezier(.55,0,.2,1)}
    3.417%{--z:2.22; translate:-28.8% -75.5%}
    …
  }
  @media (min-aspect-ratio:1/1){ .x-map{animation-name:x-cam-wide} @keyframes x-cam-wide{…} }
}
```

**1章ぶんのキーフレーム**は、止まる区間（章の±0.18）と、動く区間（残り）でできている。

```
進行度   章iの手前0.75%  章iの後0.75%             章i+1の手前0.75%
          │←──止まる──→│←────動く────→│←──止まる──→│
          値 A (--z, translate)         値 B
```

- 「止まる」ために、同じ値の2点を置く（`0%` と `0.75%` が同じ値）。
- 動く区間のイージングは、**区間の始まりのキーフレームに書いた `animation-timing-function`** で決まる。`0.75%` の行がそれで、この点から次の点までの動きに効く。
- **引き（フライオーバー）**：離れた2つの視点だと、直接動くと目が追えない。そのときは、動く区間の**真ん中に倍率を下げた点**を挟む。前半は `ease-in`、後半は `ease-out` にして、真ん中でいちばん速くなる（上の `1.60`、`ease-in`/`ease-out` の行）。

```
倍率 z
  6 ┤■■■                         ■■■        止まる(章i)
    │   ╲                       ╱           動く(ease-in → ease-out)
  2 ┤    ╲        ╱╲          ╱
    │      ╲____╱    ╲____╱               ← 引き（z を下げて、また寄る）
    └───────────────────────────────▶ 進行度
```

- 縦長はカードが下半分を占めるので、注目点を画面の上寄りに置く（`translate` のY）。横長はカードが左下なので、注目点を右上寄りに置く。生成スクリプトの `LAYOUTS` の `sx, sy, wu, hu` がその設定。
- **カメラ全体を `prefers-reduced-motion:no-preference` で囲む**。「視差効果を減らす」設定の人には、カメラが動かない（点の出現などは残る）。

#### ラベルの大きさを一定に保つ

地図を6倍に拡大すると、中のラベルも6倍になってしまう。それを打ち消す。

```css
.x-m{ …; transform-origin:0 50%; scale:calc(1 / var(--z)); }
```

`--z` は `inherits:true` で登録したので、`x-map` で動いている値が、中のラベルにも届く。ラベルは `1/--z` 倍されて、見た目の大きさが変わらない。左向きのラベル（`x-ml`）は `transform-origin:100% 50%` と `translate:-100% 0`。

#### 背景を150%にして、四辺をぼかす

```css
.x-ext{ position:absolute; left:-25%; top:-25%; width:150%; height:150%;
  mask-image:linear-gradient(to right,transparent,#000 10%,#000 90%,transparent),
             linear-gradient(transparent,#000 10%,#000 90%,transparent);
  mask-composite:intersect; }
#page-content .x-ext{max-width:none}
```

- 引いたとき（`--z` が1未満や、横長の画面）に、地図の端が見えないよう、背景は箱より25%ずつ広く描く。
- 2枚のグラデーションを `intersect` で重ねると、**上下左右とも端が透ける**マスクになる。
- 最後の行は、Sigma-9 の `#page-content div{max-width:100%}` が `width:150%` を100%に潰すのを、詳しさで押し返している（これを入れないと背景が欠ける。実際にプレビューで起きた）。

### 4.2 点（崩壊事象）の層

約104万点から2,624点を選び、**時間帯ごとに15枚の層**に分けた。1枚の層は、1つの `div` と1つのSVG背景。

```css
.x-d-d1{ left:53.1%; top:61.4%; width:12.2%; height:13.8%; background-image:url("data:image/svg+xml,…"); }
```

- 層は、その中の点の**外接矩形**に合わせて小さくしてある（`left/top/width/height`）。全画面の画像を15枚持つより軽い。
- SVGの中身は、点1つが**長さ0の線＋丸い線端**。

```
<path d='M 120 340 h0 m 14 -9 h0 m -3 22 h0 …' stroke-linecap='round' stroke-width='2.8' stroke='rgb(255,110,82)' …/>
```

  `M x y h0` で点、`m dx dy h0` で次の点（相対座標）。1点あたり約10バイト。`<circle>` を1つずつ書くと1点50バイト前後になるので、数分の一で済む。
- 点の大きさ（`stroke-width`）は重要度で3段階（`DOT_STYLE`）。特別な層：`x3`（関東外の単発、黄）、`x4`（2015年の異常、青）、`x5`（点滅する終息前の点）。
- **出方**：層ごとのキーフレームで不透明度を動かす。

```css
@keyframes x-k-d0a{
  0%,8.333%        {opacity:0}      /* まだ出ない */
  11.905%,13.958%  {opacity:1}      /* 出る時間帯。0→1へ上がる */
  15.208%,80.625%  {opacity:0.8}    /* 出そろった後の濃さ */
  81.875%,97.292%  {opacity:0.22}   /* 余災域が全面に広がったら薄く */
  98.542%,100%     {opacity:0.08}   /* 終息後はほぼ消える */
}
```

  「出る時間帯」は、元データの時刻（その層の `from`〜`to`）を進行度に直して決めている。章の時刻とスクロール位置は、生成時に対応を持っている（`prog()`）。
- 点の層には `filter:blur` などを使わず、**不透明度だけ**で動かしている。15枚を重ねるので、重い効果は避けた（実機での重さは未確認）。

### 4.3 融解域（広がる赤紫の面）

```css
.x-meltw{filter:drop-shadow(0 0 3px rgba(255,90,160,.95))}
.x-melt{ position:absolute; inset:0; background:rgba(190,40,110,.34);
         clip-path:polygon(50% 50%,50% 50%,50% 50%); opacity:0 }
@keyframes x-k-melt{ 0%,8.333%{clip-path:polygon(59.3% 69.6%, … 48点 …)} … }
```

- 面は**単色の四角**で、`clip-path:polygon()` の形で切り抜く。形が章ごとに変わる＝融解域が広がる。
- `polygon()` は**頂点の数が同じなら補間される**。そこで、章ごとの形を**必ず48頂点**にしてある（元データは360頂点を間引いた）。
- 輪郭の光は `filter:drop-shadow`。ただし `clip-path` と同じ要素に付けると、**光ごと切り抜かれる**。そこで、光だけを外側のラッパー（`x-meltw`）に付けた。
- 最初は頂点が3つ（中心の1点）で `opacity:0`。対応するブラウザでだけ `@supports` の中で `opacity:1` にして、アニメーションに任せる。

### 4.4 区域線・瓦礫・波・鉄道と道路

- `x-zr`（圏央道の輪）、`x-zf`（余災域の面と外周）、`x-rb`（瓦礫の山）、`x-net`（鉄道と道路）は、それぞれ**全面のSVG背景1枚**。不透明度のキーフレームで、章ごとに出す／薄くする。`x-net` は災害が進むと薄くなる（0.9 → 0.55 → 0.35）。
- **波**（`x-wv`）は、`border` だけの円。`scale:0` から `1` へ広がりながら `opacity` が下がるだけ。位置は余災域の中心（`left/top`）。スクロールの特定の区間（約1章ぶん、4.2%）で起きる。動きなので `prefers-reduced-motion` の中。
- **点滅**（`x-sp`）は、時間で動く唯一のアニメーション（`x-blink 3.4s infinite`）。外側の `x-sg` を、スクロールの不透明度キーフレーム（`x-k-x5`）で出し入れし、内側の `x-sp` だけが時間で明滅する（二重にしたのは、スクロールの動きと時間の動きを別の要素に分けるため）。スクロール連動に対応していない環境では、`x-sg` を `display:none` にして出さない。

### 4.5 ラベル付きの点

```html
[[div class="x-m x-gc x-ml x-p8 x-v2"]]
八王子・多摩 企業都市
[[/div]]
```

| クラス | 意味 |
| --- | --- |
| `x-m` | ラベル共通：小さな点（`:before`）＋文字。`opacity:0` が既定 |
| `x-g?` | 種類：`gn` 要石など、`gk` 新都心、`gc` 企業都市、`ga` 自治区、`gl` 地方拠点、`gr` 圏の縁、`gm` 主要地点、`gb` 瓦礫、`ge` 出来事、`gz` 主要都市、`gy` 都市、`gq` 町・地区、`gp` 県名 |
| `x-ml` | 文字を点の左に出す |
| `x-p8` | 位置：`.x-p8{left:51.77%;top:75.88%}`（地図の箱に対する%）。1個ずつ生成される |
| `x-v2` | いつ出すか：`@keyframes x-v2`。**同じ出し方のラベルは同じ名前を共有する**（103通り） |
| `x-o1`〜`x-o4` | 同じ章の出来事ラベルを縦にずらす（重なり回避） |

- 出し入れは、**不透明度を0/1に切り替えるだけ**（`x-v?`）。切り替えは章の境の±0.6%の短い区間でする。

```css
@keyframes x-v1{ 0%,68.125%{opacity:0}  69.375%,100%{opacity:1} }
```

- **地名の重なり回避は、実行時でなく生成時**に済ませてある。章ごとのカメラの倍率と位置から、各地名の画面上の位置を計算し、ほかのラベルと重なるものを落とす。その結果が `x-v?` のキーフレームに入る。ブラウザは計算していない。したがって、**画面の大きさが違うと、重なり方も少し変わる**（縦長のスマホを基準に判定し、横長はそれより余裕があるので問題にならない）。

### 4.6 HUD（時刻・件数）と進行バー

- 画面の上端の表示は、**章ごとに1ブロック**（`x-h x-k-h0` 〜 `x-h x-k-h24`）。全部を重ねて置き、該当する章のブロックだけ `opacity:1` にする。数字をアニメーションさせる方法がCSSにはないので、**章ごとの値を文字として持っておき、切り替える**。

```css
@keyframes x-k-h1{ 0%,1.458%{opacity:0}  2.708%,5.625%{opacity:1}  6.875%,100%{opacity:0} }
```

- 件数の帯（`x-cb`）は、`scale: 0 → 1` の横の伸び。キーフレームは章ごとの累計件数（0〜1に正規化）。
- 上端の細い金色の線（`x-pb`）は、`scale: 0 → 1`、全期間で線形。

### 4.7 カード（章の文章）

`x-card` は、通常のブロックのCSS（余白、枠、文字の大きさ）だけ。動きは**スクロールそのもの**（区画が上へ流れる）。縦長では下端に全幅（ボトムシート）。横長（縦横比1:1以上）では左下に幅 `min(28rem,42%)`。

## 5. 縦長・横長・全幅

### 5.1 画面の縦横比で構図を変える

```css
@media (min-aspect-ratio:1/1){
  .x-card{ right:auto; left:16px; bottom:16px; width:min(28rem,42%); }
  .x-hud{ right:auto; width:min(34rem,50%) }
  …
}
```

カメラも同じ条件で `x-cam-wide` に切り替わる（§4.1）。

### 5.2 Sigma-9 を画面幅いっぱいにする

Sigma-9 は本文を `#content-wrap{max-width:1040px}` と `#main-content{margin:0 2em 0 22em}` で細くする。上書き：

```css
#content-wrap{max-width:none; margin:0 auto}
#content-wrap #main-content{margin:0; padding:0; max-width:none}
@media (min-width:768px){
  #content-wrap #side-bar{ position:fixed; … transform:translateX(calc(-100% + 14px)); transition:transform .25s }
  #content-wrap #side-bar:hover, #content-wrap #side-bar:focus-within{transform:none}
}
```

- `#content-wrap #main-content` と**idを2つ重ねる**のは、`!important` を使わずに、テーマと同じ種類のセレクタに勝つため。
- 本文の左の余白がなくなるので、サイドバーは邪魔になる。**幅768px以上では左端のドロワーにたたむ**（14pxだけ見える。マウスを寄せるとか、フォーカスで開く）。767px以下はテーマ標準の仕組みのまま。
- ヘッダー、トップバー、フッターは触らない（SCP-JPのサイト規則）。
- 実サイトで効くか、ドロワーの背景色（白固定）が合うか、タッチ操作のタブレットで開けるかは**未確認**。

## 6. 生成のしくみ（読み方・直し方の入口）

CSSの大半は手書きではなく、`tools/build_wikidot.py` が作る。

```
../data/story.js, model.js, terrain.js   元の設定（章の文面・時刻・旗・点の生成）
        │  node tools/extract_data.js
        ▼
tools/data.json                            章・点・融解域・地点
tools/net.json, places.py, japan.geojson  鉄道道路・地名・海岸線
        │  python3 tools/build_wikidot.py
        ▼
tokyo-incident-map.wikidot.txt             貼り付け用ソース（CSSと本文）
        │  python3 tools/make_preview.py
        ▼
preview.html                               Wikidotを近似した枠でのプレビュー
```

| 知りたいこと | 見る場所（`build_wikidot.py`） |
| --- | --- |
| 章の境の切り替えの幅、止まる時間の幅 | `FADE`（章の0.15）、`HALF`（章の0.18） |
| 進行度 `i/(N-1)`、章の境 `(i+.5)/(N-1)` | `p_of()`、`boundary()` |
| キーフレームの書き出し（同じ値の連続を省く） | `keyframes()`、`step_knots()`、`level_knots()` |
| カメラの倍率・位置・引き | `LAYOUTS`、`camera()`、`fly_z()`、`camera_keyframes()` |
| イージング | `EASE_IO`、`EASE_IN`、`EASE_OUT` |
| 点の層・色・大きさ | `layer_css()`、`DOT_STYLE`、`SPECIAL`、`dots_path()` |
| 地名の選択と重なり回避 | `PLACE_ITEMS()`、`_cull()`、`choose_places()` |
| 静的CSS（見た目） | `CSS_STATIC`、`SUPPORTS_STATE` |
| 導入・出典の文面 | `INTRO`、`OUTRO` |

## 7. 改造レシピ

| やりたいこと | 方法 |
| --- | --- |
| 色や文字の大きさを変える | `.x-root` の変数（`--x-red` など）と、`CSS_STATIC` の該当行。ソースを直接直してもよい（そのまま貼れるCSSなので、生成を通さず `.txt` を直接編集しても動く） |
| 章の文面を変える | `../data/story.js` を直し、`extract_data.js` → `build_wikidot.py` |
| 章の止まる時間を長くする | `HALF` を大きくする（0.18 → 0.3 など）。動く時間は短くなる |
| もっと寄る／引く | `LAYOUTS` の `zmax` / `zmin`、章の表示範囲（`story.js` の `bounds`） |
| イージングを変える | `EASE_IO`（直接動くとき）、`EASE_IN`/`EASE_OUT`（引きの前半・後半） |
| 引きを入れない | `fly_z()` が `None` を返すようにする（またはしきい値 `0.8` を `0` に） |
| 地名を足す | `tools/places.py` の `PLACES` に `(名前, 経度, 緯度, 階層)`。`check_places.py` で陸の近くか確かめる |
| 点を増やす／減らす | `extract_data.js` の抽出数と `SPLIT`（層の数）。ただしソースが大きくなる |
| 鉄道・道路の太さ | `build_wikidot.py` の `net_svg` の `stroke-width`（データURIの中。後から変えるにはここを直して作り直す） |
| 不要な層を省く | 層を1つ減らすと、`div` 1つ、背景画像1枚、キーフレーム1つが減る |

## 8. 対応していない環境での振る舞い

- **スクロール連動に対応していない**（`@supports (animation-timeline:view())` が偽）：地図は動かない。全期間の分布図が固定で出て、章のカードが重なって出る。カードには時刻・累計・出典があるので、年表として読める。
  - 静的な側では、点の層（`opacity:.7`）、圏央道の輪、主要都市名（`gz`）と県名（`gp`）が見える。`@supports` の中で、これらの初期の不透明度を `0` に切り替える（動かせる環境でだけ、スクロールで出す）。その他のラベルは、静的な側では最初から隠れている。
- **「視差効果を減らす」**：カメラと波と点滅が止まる。点の出現と融解域の変化は残る。
- 対応ブラウザは Chrome・Edge 115以降、Safari 26以降。Firefox は159で既定有効になったとの報道があるが、**未確認**（[README](README.md) の「対応ブラウザ」）。
- `@property`（Safari 16.4以降）、`scale`/`translate` の個別プロパティ、`mask-composite`、`svh` も使っている。

## 9. 用語

| 用語 | 意味 |
| --- | --- |
| 進行度 | 時間軸 `--story` の0〜1。0＝舞台が貼り付き始め、1＝外れる時 |
| 章 | 25枚の画面。進行度 `i/24` に対応 |
| 層 | 時間帯ごとの点のSVG背景（15枚） |
| 倍率 `--z` | カメラの拡大率。ラベルの打ち消しにも使う |
| 止まる／動く | カメラの2つの区間。止まる幅は章の±0.18、動く幅は残り |
| 引き | 離れた視点の間で、いったん倍率を下げる中間キーフレーム |
| データURI | `url("data:image/svg+xml,…")`。画像ファイルを上げずにCSSに埋め込む |
| 生成時の重なり回避 | ラベルの出し分けを、ブラウザではなく生成スクリプトが計算して `x-v?` に入れること |

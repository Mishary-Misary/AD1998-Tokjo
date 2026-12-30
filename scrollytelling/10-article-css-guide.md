# 記事を書くための CSS 解説書（地図が飛ぶスクロールテリング）

[デモ記事](examples/wikidot-article.txt)の本文部分を、自分の記事に応用するための手引き。`[[module CSS]]` と `[[div]]` だけで作り、JavaScript は使わない。

> **確かめた範囲**：§1 の最小例と付録A は、Chromium の簡易変換（Sigma-9 と記事テンプレートを当てた模擬表示を含む）で動きを確かめた。**本物の Wikidot、Safari、Firefox、実機は未確認。** とくに fly-to に使う `@container style()` を本物の Wikidot が通すかは分かっていない。最初に §1 を練習ページに貼って確かめること。

## 0. しくみ

1. 地図（絵）を画面に**固定**する（`position:sticky`）。
2. その上を、段落のカードが**流れる**。
3. いま何番目の段落かを、スクロール量から `--step` という番号にする。
4. 番号が変わると、絵の**位置と大きさ**を変える。`transition` があるので「飛ぶ」ように見える。

対応していないブラウザ、「視差効果を減らす」の設定、高さ480px未満の画面では、動きの指定が丸ごと無効になり、絵の下に本文が順に並ぶ。

## 1. まず貼って動かす

3段落の最小例（[examples/guide-minimal.txt](examples/guide-minimal.txt)）。画像ファイルは不要で、背景はCSSで描いた仮の地図。全文をコピーして練習ページに貼る。

```
[[module CSS]]
/* ===== 1. 土台 ===== */
.t-story{container:story / inline-size; position:relative; background:#121417; color:#ECEEF2; line-height:1.75}
.t-story p{margin:0; padding:0}

/* ===== 2. 基本形（動かない時はこの見た目） ===== */
#page-content .t-stage{position:relative; width:100%; max-width:40rem; margin:0 auto; aspect-ratio:4/3; overflow:hidden}

/* world：見たい点が中心に来る正方形 */
.t-world{--ws:min(100cqw,40rem); position:absolute; left:50%; top:50%; width:var(--ws); height:var(--ws);
  margin:calc(var(--ws) / -2) 0 0 calc(var(--ws) / -2)}

/* map：絵。位置と大きさがカメラになる。初期値は全体 */
#page-content .t-world, #page-content .t-map{max-width:none}
.t-map{position:absolute; left:0; top:0; width:100%; height:100%;
  background:
    radial-gradient(circle at 25% 30%, #2F4A6B 0 6%, transparent 6.2%),
    radial-gradient(circle at 70% 40%, #5A3A3A 0 9%, transparent 9.2%),
    radial-gradient(circle at 55% 75%, #2F5A48 0 7%, transparent 7.2%),
    repeating-linear-gradient(0deg, transparent 0 9.8%, #4A505A 9.8% 10%),
    repeating-linear-gradient(90deg, transparent 0 9.8%, #4A505A 9.8% 10%),
    #1D2025}

/* 地点の層と地点 */
.t-m{position:absolute; left:0; top:0; width:100%; height:100%}
.t-p{position:absolute; width:0; height:0}
.t-p:before{content:""; position:absolute; left:-8px; top:-8px; width:12px; height:12px;
  border:2px solid #121417; border-radius:50%; background:#8AB8F5}
.t-l{position:absolute; left:12px; top:-12px; width:max-content; font-size:.875rem; font-weight:600; line-height:1.5rem}

/* 段落のカード */
.t-step{box-sizing:border-box; padding:1rem}
/* 幅の上限は #page-content を付けないと Sigma-9 に負ける */
#page-content .t-card{box-sizing:border-box; width:100%; max-width:30rem; margin:0 auto; padding:1rem; border-radius:.75rem; background:rgb(29 32 37/.92)}
#page-content .t-card h3{margin:0 0 .5rem; padding:0; color:#ECEEF2; font-size:1.25rem}

/* ===== 3. 動き（対応ブラウザで、動きを減らす設定でない時だけ） ===== */
@media screen and (prefers-reduced-motion:no-preference) and (min-height:30rem){
@supports (animation-timeline:view()) and (animation-range:contain){

  /* 舞台を画面に固定し、段落を同じ場所に重ねる */
  .t-chapter{display:grid; grid-template-columns:minmax(0,1fr); view-timeline:--ch block}
  .t-stage, .t-steps{grid-area:1/1; min-width:0}
  #page-content .t-stage{position:sticky; top:0; align-self:start; max-width:none; aspect-ratio:auto;
    height:100vh; height:100svh}
  .t-stage .t-world{--ws:min(112cqw,64vh); --ws:min(112cqw,64svh); top:46%}
  .t-steps{position:relative; z-index:2}
  .t-step{display:grid; align-content:end; min-height:100vh; min-height:100svh}

  /* スクロールの進みを段落番号 --step にする（段落が3つの場合） */
  .t-chapter .t-stage{animation:t-steps3 1ms linear both;
    animation-timeline:--ch; animation-range:contain 0% contain 100%}
  @keyframes t-steps3{0%,25%{--step:0} 25.01%,75%{--step:1} 75.01%,100%{--step:2}}

  /* 番号が変わったら、時間をかけて移る */
  .t-map{transition:left 1s ease, top 1s ease, width 1s ease, height 1s ease}
  .t-m{opacity:0; transition:opacity .2s}
  .t-world{animation:1s ease-in-out}
  @keyframes t-dip2{50%{scale:.6}}

  /* 段落ごとのカメラと地点 */
  @container style(--step:0){
    .t-story .t-map{left:0%; top:0%; width:100%; height:100%}
    .t-story .t-m0{opacity:1; transition-delay:.7s}
  }
  @container style(--step:1){
    .t-story .t-map{left:-160%; top:-70%; width:300%; height:300%}
    .t-story .t-m1{opacity:1; transition-delay:.7s}
  }
  @container style(--step:2){
    .t-story .t-map{left:-170%; top:-250%; width:400%; height:400%}
    .t-story .t-m2{opacity:1; transition-delay:.7s}
    .t-story .t-world{animation-name:t-dip2}
  }

  /* 広い画面：カードを左、地図の中心を右へ */
  @container story (min-width:52.5rem){
    .t-step{align-content:center}
    #page-content .t-card{max-width:26rem; margin:0 0 0 2rem}
    .t-stage .t-world{--ws:min(60cqw,120vh); --ws:min(60cqw,120svh); left:72%; top:50%}
  }
}}
[[/module]]

[[div class="t-story"]]
[[div class="t-chapter"]]

[[div class="t-stage"]]
[[div class="t-world"]]
[[div class="t-map"]]
[[div class="t-m t-m0"]]
[[div class="t-p" style="left:25%; top:30%;"]]
[[span class="t-l"]]A地点[[/span]]
[[/div]]
[[div class="t-p" style="left:70%; top:40%;"]]
[[span class="t-l"]]B地点[[/span]]
[[/div]]
[[div class="t-p" style="left:55%; top:75%;"]]
[[span class="t-l"]]C地点[[/span]]
[[/div]]
[[/div]]
[[div class="t-m t-m1"]]
[[div class="t-p" style="left:70%; top:40%;"]]
[[span class="t-l"]]B地点[[/span]]
[[/div]]
[[/div]]
[[div class="t-m t-m2"]]
[[div class="t-p" style="left:55%; top:75%;"]]
[[span class="t-l"]]C地点[[/span]]
[[/div]]
[[/div]]
[[/div]]
[[/div]]
[[/div]]

[[div class="t-steps"]]
[[div class="t-step"]]
[[div class="t-card"]]
+++ 全体を見る
1つめの段落。3つの地点がすべて見える。
[[/div]]
[[/div]]
[[div class="t-step"]]
[[div class="t-card"]]
+++ B地点へ寄る
2つめの段落。地図が3倍になり、B地点が中心に来る。
[[/div]]
[[/div]]
[[div class="t-step"]]
[[div class="t-card"]]
+++ C地点へ飛ぶ
3つめの段落。途中でいったん引いてから、C地点に寄る。
[[/div]]
[[/div]]
[[/div]]

[[/div]]
[[/div]]
```

期待する動き：①3地点が見える → ②B地点に寄る → ③いったん引いてC地点に飛ぶ。

## 2. div の構造

```
t-story                  記事全体。幅を測る入れ物
└ t-chapter              1章。スクロールの進みを測る箱
  ├ t-stage              画面に固定する舞台（絵の表示窓）
  │ └ t-world            「見たい点」が置かれる正方形
  │   └ t-map            絵。位置と大きさがカメラ
  │     ├ t-m t-m0       段落0で出す地点の層
  │     │ └ t-p          地点（left / top で位置を指定）
  │     │   └ t-l        ラベル
  │     ├ t-m t-m1       段落1で出す層
  │     └ t-m t-m2       段落2で出す層
  └ t-steps              段落の列
    └ t-step             1段落。画面1枚ぶんの高さ
      └ t-card           本文のカード
```

守ること：

- **`t-stage` と `t-steps` は兄弟にする。** 同じ場所に重ねるため。
- **地点は `t-map` の中に入れる。** 絵と一緒に動く。
- **`--step` を使えるのは `t-stage` の中だけ。** カードは舞台の外なので、段落番号で見た目を変えられない。
- `[[div]]` の開きと閉じは、それぞれ1行に書く。閉じ忘れると以降が全部崩れる。
- Wikidot は行を `<p>` で包むので、`.t-story p{margin:0; padding:0}` を入れる。
- 空の `[[div]]` は本物で未確認。中身を入れて使う。
- 位置は `style="left:25%; top:30%;"` と div に直接書ける（[Wikidot は class と style を通すとされる](https://scuttle.atlassian.net/wiki/x/AoBBW)）。

## 3. どのプロパティが何をしているか

### 3.1 土台と基本形（動かない時の見た目）

| セレクタ | 指定 | 役割 |
| --- | --- | --- |
| `.t-story` | `container:story / inline-size` | この箱の幅を `cqw` と `@container story (...)` で参照できる |
| `.t-stage` | `width:100%` | **必須**。無いと固定した時に幅が0になる（`margin:0 auto` のため） |
| `.t-stage` | `aspect-ratio:4/3; overflow:hidden` | 静止時の表示窓。はみ出た絵を切る |
| `.t-world` | `left:50%; top:50%; margin:(-幅/2)` | 正方形の中心を窓の中心に合わせる。`left` `top` を変えると、見たい点が画面のどこに来るかが変わる |
| `.t-world` | `--ws` | 正方形の一辺。大きくすると全体が拡大する |
| `.t-map` | `position:absolute; width:100%; height:100%` | 初期状態は絵の全体 |
| `.t-map` | `background:… 0 0/100% 100% no-repeat` | 絵。箱に合わせて伸び縮みする |
| `.t-p` | `width:0; height:0` | 地点は「大きさの無い点」にする。丸は `:before`、文字は `.t-l` をそこからずらして置く |

丸もラベルも px で指定するので、地図を何倍にしても大きさは変わらない。

### 3.2 舞台の固定と重ね合わせ

| セレクタ | 指定 | 役割 |
| --- | --- | --- |
| `.t-chapter` | `display:grid; grid-template-columns:minmax(0,1fr)` | 1列のグリッド |
| `.t-stage, .t-steps` | `grid-area:1/1` | 同じマスに入れて重ねる（負の余白は使わない） |
| `.t-stage` | `position:sticky; top:0; align-self:start` | 章を読む間、画面上端に留まる |
| `.t-stage` | `height:100vh; height:100svh` | 画面いっぱい。2つ書くのは `svh` 非対応への保険 |
| `.t-steps` | `position:relative; z-index:2` | カードを絵の上に出す |
| `.t-step` | `min-height:100svh; align-content:end` | 1段落＝画面1枚。カードは下寄せ |

**親のどこかに `overflow:hidden` や `auto` があると、`sticky` は効かない。**

### 3.3 段落番号を作る

```css
.t-chapter{view-timeline:--ch block}                     /* 章の通過を「時計」にする */
.t-chapter .t-stage{
  animation:t-steps3 1ms linear both;                    /* 先に animation を書く */
  animation-timeline:--ch;                               /* 後から時計を差し替える */
  animation-range:contain 0% contain 100%;               /* 章が画面を覆っている間 */
}
@keyframes t-steps3{0%,25%{--step:0} 25.01%,75%{--step:1} 75.01%,100%{--step:2}}
```

- `animation` の一括指定は `animation-timeline` を初期値に戻すので、**必ずこの順で書く**。
- 時間の `1ms` は、0にしないための値。実際の進みはスクロールが決める。
- `%` は段落数で変わる（段落と段落の中間で切り替える）。

| 段落数 | keyframes |
| --- | --- |
| 2 | `0%,50%{--step:0} 50.01%,100%{--step:1}` |
| 3 | `0%,25%{--step:0} 25.01%,75%{--step:1} 75.01%,100%{--step:2}` |
| 4 | `0%,16.67%{--step:0} 16.68%,50%{--step:1} 50.01%,83.33%{--step:2} 83.34%,100%{--step:3}` |
| 5 | `0%,12.5%{--step:0} 12.51%,37.5%{--step:1} 37.51%,62.5%{--step:2} 62.51%,87.5%{--step:3} 87.51%,100%{--step:4}` |

N段落なら、番号 k と k+1 の境目は `(k+0.5) ÷ (N−1) × 100%`。

### 3.4 番号ごとのカメラと地点

```css
@container style(--step:1){
  .t-story .t-map{left:-160%; top:-70%; width:300%; height:300%}   /* カメラ */
  .t-story .t-m1{opacity:1; transition-delay:.7s}                  /* 着く頃に地点を出す */
}
```

- `@container style(--step:1)` は「親の `--step` が1なら」という条件。
- セレクタの頭に `.t-story` を付けるのは、基本の指定より確実に強くするため。デモでは、外すと地点の遅れ（`.7s`）が効かなくなった。

### 3.5 fly-to（飛ぶ動き）

```css
.t-map{transition:left 1s ease, top 1s ease, width 1s ease, height 1s ease}
.t-m{opacity:0; transition:opacity .2s}
.t-world{animation:1s ease-in-out}
@keyframes t-dip2{50%{scale:.6}}          /* 途中で6割まで引く */
@container style(--step:2){
  .t-story .t-world{animation-name:t-dip2}
}
```

- 移動は `.t-map` の `transition`。秒数を変えれば速さが変わる。
- 途中の「引き」は `.t-world` の `scale`。数字が小さいほど大きく引く。
- **引きの keyframes は、段落ごとに別の名前にする**（`t-dip2`、`t-dip4`…）。名前が変わると再生される。
- 引きは、その段落に**着いた時**に再生される。C→B へ戻る時も引くなら `--step:1` にも指定する（その場合、A→B でも引く）。
- 引きは描画が重い。**遠い移動だけ**に付ける。

### 3.6 広い画面

```css
@container story (min-width:52.5rem){     /* 記事の幅が840px以上 */
  .t-step{align-content:center}                                   /* カードを縦中央に */
  #page-content .t-card{max-width:26rem; margin:0 0 0 2rem}       /* 左に寄せる */
  .t-stage .t-world{--ws:min(60cqw,120svh); left:72%; top:50%}    /* 見たい点を右へ */
}
```

画面ではなく**記事の列の幅**で切り替わる。Sigma-9 の標準の列は約700px（模擬表示で確認）なので、この指定は効かず、狭い画面の配置になる。デモの記事テンプレートは列が広い（最大1040px）。

### 3.7 Sigma-9 との衝突

Sigma-9 には `#page-content div{max-width:100%}` がある。ID を含むので、クラスだけの `max-width` は負ける。

- 絵が拡大されない → `#page-content .t-world, #page-content .t-map{max-width:none}`
- カードが横いっぱいに広がる → `#page-content .t-card{max-width:30rem}`

**`max-width` を書く時は、いつも `#page-content` を付ける。**

## 4. 自分の記事にする手順

### 4.1 絵を用意する

- **正方形**にする（計算が簡単になる）。
- 拡大に耐えるのは SVG。PNG などは、4倍に寄るなら一辺2000px以上を目安にする。
- ページの添付ファイルにアップロードし、`.t-map` の背景を差し替える。

```css
.t-map{background:url("添付ファイルのURL") 0 0/100% 100% no-repeat}
```

URL はふつう `https://サイト名.wdfiles.com/local--files/ページ名/ファイル名` の形。ページのファイル一覧からコピーするのが確実。

### 4.2 地点の位置を測る

画像編集ソフトで、地点のピクセル座標を読む。

```
px = 横の座標 ÷ 画像の幅       py = 縦の座標 ÷ 画像の高さ
```

2000×2000の画像で (1400, 800) なら px=0.70、py=0.40。div には `style="left:70%; top:40%;"` と書く。

### 4.3 カメラの値を計算する

点 (px, py) を中心に、倍率 s で見る時：

```
left   = (0.5 − s × px) × 100%
top    = (0.5 − s × py) × 100%
width  = s × 100%
height = s × 100%
```

例：px=0.70、py=0.40、s=3 → `left:-160%; top:-70%; width:300%; height:300%`。全体を見る時は s=1（`left:0; top:0; 100%`）。

倍率の目安（デモの地図の場合）：全景 1.4〜2.2、地区 3〜5、地点 6〜11。地図の端に近い点を見ると、余白が出ることがある。

### 4.4 段落を増やす

1. `t-steps` に `t-step` を足す。
2. `t-map` に `t-m t-m3` の層を足し、地点を入れる。
3. keyframes を段落数に合わせて書き直す（§3.3の表）。
4. `@container style(--step:3){…}` を足す。

本文は**80字くらいまで**にする。カードが画面より高くなると、本文と地図がずれる。長い話は段落を分ける。

### 4.5 章を増やす

章ごとに別のクラスを付け、keyframes とカメラの指定をその章に限る。

```
[[div class="t-chapter t-ch2"]]
```

```css
.t-ch2 .t-stage{animation-name:t-steps5}        /* 章2は5段落。§3.3 の指定より後に書く */
@container style(--step:0){
  .t-story .t-ch2 .t-map{left:…}                /* .t-ch2 を必ず付ける */
}
```

`t-steps5` の keyframes は、§3.3 の表の5段落の行をその名前で足す。章が2つ以上なら、1章目の指定にも `.t-ch1` を付ける。`view-timeline` の名前は、全章で同じでよい。

### 4.6 見た目を変える

| 変えたいこと | 直す所 |
| --- | --- |
| 色 | `.t-story` の背景と文字色、`.t-card` の背景、`.t-p:before` の色 |
| 見たい点の画面内の高さ（スマホ） | `.t-stage .t-world` の `top:46%` |
| 全体の寄り具合 | `--ws`（`112cqw` を大きくすると寄る） |
| カードの位置 | `.t-step` の `align-content`（`end` / `center`） |
| 飛ぶ速さ | `.t-map` の `transition` の `1s`。地点の遅れ `.7s` も合わせる |
| 地点の形 | `.t-p:before`。ラベルを左に出すには `.t-l{left:auto; right:12px}` を別クラスで指定 |

## 5. 崩れた時

| 症状 | 原因と対処 |
| --- | --- |
| 舞台が固定されない | 親に `overflow:hidden` / `auto` がある。画面の高さが30rem未満。非対応ブラウザ |
| 絵の位置がおかしい、切れない | `.t-stage` の `width:100%` が無い |
| 絵が拡大されない | `#page-content .t-map{max-width:none}` が無い |
| 固定はされるが、地図が動かず地点も出ない | `@container style()` が効いていない → **付録A** |
| 章の途中で段落がずれる | keyframes の % が段落数と合っていない。カードが画面より高い |
| CSS 全体が効かない | `&` が入っている（コメントも不可）。`{ }` の数が合っていない |
| 全く動かない | 「視差効果を減らす」がオン。Chrome・Edge 115、Safari 26 より古い（Firefox は実機で確認） |

切り分けには、`@media` と `@supports` のブロックを一時的に消して、基本形だけを表示する。

## 6. 公開前の確認

- スマホと PC で、上から下まで見る。横にはみ出さないか。
- 「視差効果を減らす」をオンにして、全文が読めるか。
- 地図や地点が見えなくても、本文だけで話が通じるか。
- `&` と `!important` が無いか。
- レート、上部バー、フッター、ライセンス表示を隠していないか。
- 地図や画像の出典を書いたか。

## 付録A：style クエリが使えない場合

§1の「スクロールの進みを段落番号」から「段落ごとのカメラと地点」の終わりまで（「広い画面」の手前まで）を、次に置き換える。飛ぶ動きではなく、**スクロールした分だけ地図が動く**。

```css
/* スクロール量に合わせて動かす（style クエリを使わない） */
.t-chapter .t-map, .t-chapter .t-m{animation-duration:1ms; animation-timing-function:linear; animation-fill-mode:both;
  animation-timeline:--ch; animation-range:contain 0% contain 100%}
.t-chapter .t-map{animation-name:t-cam}
.t-chapter .t-m0{animation-name:t-on0}
.t-chapter .t-m1{animation-name:t-on1}
.t-chapter .t-m2{animation-name:t-on2}
@keyframes t-cam{
  0%,9%{left:0%; top:0%; width:100%; height:100%}
  41%,59%{left:-160%; top:-70%; width:300%; height:300%}
  91%,100%{left:-170%; top:-250%; width:400%; height:400%}
}
@keyframes t-on0{0%,25%{opacity:1} 25.01%,100%{opacity:0}}
@keyframes t-on1{0%,25%{opacity:0} 25.01%,75%{opacity:1} 75.01%,100%{opacity:0}}
@keyframes t-on2{0%,75%{opacity:0} 75.01%,100%{opacity:1}}
```

各段落の位置 `k ÷ (N−1) × 100%` の前後 `0.18 ÷ (N−1) × 100%` は止め、間だけ動かす（3段落なら 0〜9%、41〜59%、91〜100%）。

## 付録B：デモ記事との対応

デモは最小例と同じ作り（同じクラス名）に、次を足したもの。必要な部分だけ [story.css](examples/tools/story.css) と [story-motion.css](examples/tools/story-motion.css) から持ってくる。

| クラス | 役割 |
| --- | --- |
| `t-bar` | 上の帯。目次は `[[collapsible]]` |
| `t-cover`、`t-veil` | 表紙 |
| `t-head`、`t-prog` | 章扉と進行表示 |
| `t-ms` | 動かない時の図に出す地点（章ごと）。最小例は全部の層を出すだけ |
| `t-at0`、`t-at1` … | 地点の位置（`style` の代わりにクラスで指定） |
| `t-cn`、`t-cf`、`t-n` | 地名（寄った時／引いた時） |
| `t-node`、`t-ring`、`t-lt`、`t-up`、`t-down` | 地点の形と、ラベルの向き |
| `t-meta`、`t-tag`、`t-body` | カードの日時、区分の札、本文 |
| `t-end`、`t-entry` | 出典とテキスト版 |

デモは地図を3枚重ねている（下地＝`.t-map`、寄った時の道路＝`:before`、範囲の塗り＝`:after`）。段落ごとに `opacity` を切り替える。

**書き方は2通り。** 段落が少なければ、§1を手で書き換える。多ければ、[make_story.py](examples/tools/make_story.py) の `CHAPTERS`（本文の題、経度・緯度・倍率、地点）を直して生成する。本文は `tokyo-incident-map/data/story.js` から読む。

**記事テンプレートに入れる場合**は、`[[module CSS]]` をテンプレートの module の後に置き、本文を `[[div class="article-content"]]` の中に入れる（[make_article.py](examples/tools/make_article.py) が行う）。

関連：[03 Wikidot の制約](03-wikidot-css-only.md)、[09 設計書](09-ui-design-spec.md)

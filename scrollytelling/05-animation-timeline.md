# animation-timeline の使い方

`animation-timeline` は、CSSアニメーションの**時計を「時間」から「スクロール」に付け替える**ためのプロパティ。
これ1つで、JavaScriptなしに「スクロールした分だけ動く」表現（01の③ scrub）が作れる。
[03](03-wikidot-css-only.md) の最小例も、中でこれを使っている。この文書は、その中身だけを取り出して説明する。

動く見本: [examples/03-animation-timeline.html](examples/03-animation-timeline.html)（ファイルをブラウザで開くだけ）

## 1. 何をするプロパティか

ふつうのCSSアニメーションは、`animation-duration`（例: 2秒）で進む。
`animation-timeline` を指定すると、進み具合を**スクロール位置**が決める。上に戻せば逆再生になる。

| | 普通のアニメーション | `animation-timeline` を付けたもの |
| --- | --- | --- |
| 進み方を決めるもの | 経過時間 | スクロール位置 |
| 0% から 100% | 時間が過ぎると進む | スクロールすると進む |
| `animation-duration` | 効く | **効かない**（`auto` にする） |
| 戻すと | 戻らない（再生が終わる） | スクロールを戻せば逆に動く |

`@keyframes` は今までと同じものを使える。変わるのは「何を時計にするか」だけ。

## 2. 時計は2種類

| 種類 | 書き方 | 進み方 | 向く用途 |
| --- | --- | --- | --- |
| スクロール進捗 | `scroll()` | あるスクロール枠の、上端から下端までの位置 | ページ全体の進み具合バー |
| 表示進捗 | `view()` | ある要素が画面に入ってから出るまで | 要素が見える間だけ動かす |

どちらも `animation-timeline` の値として書く。

```css
animation-timeline: scroll();        /* 最も近いスクロール枠の縦スクロール */
animation-timeline: scroll(root);    /* ページ全体（html）のスクロール */
animation-timeline: view();          /* この要素自身が画面を通る間 */
animation-timeline: view(inline);    /* 横方向（横スクロールのとき） */
```

`scroll()` と `view()` は、**その要素自身のもの**を時計にする。
別の要素を時計にしたいときは、次の「名前を付ける」を使う。

## 3. 名前を付けて、別の要素から使う

章の動きで、章とは別の要素（固定した舞台など）を動かしたいときがある。
そのときは、時計に名前を付ける。名前は `--` で始める。

```css
.chapter { view-timeline: --ch block; }   /* この要素が通る間の時計に「--ch」と名前を付ける */
.lamp    { animation-timeline: --ch; }    /* 別の要素が、その時計で動く */
```

ただし**名前は、付けた要素の子孫からしか見えない**。
`.lamp` が `.chapter` の外にあるなら、2つを含む親で `timeline-scope` を宣言する。

```css
.story { timeline-scope: --ch; }          /* 共通の親で宣言 */
```

01の§7にある落とし穴は、これのこと。見本のレシピDで確かめている。

## 4. animation-range：時計のどの部分を使うか

`view()` の時計は、要素が画面を通り過ぎる間ずっと進む。その**一部だけ**を使うのが `animation-range`。

```
        ┌──────────── 画面（スクロール枠）────────────┐
 下から  │                                             │  上へ
 入る →  entry ──→ ████ contain ████ ──→ exit  → 出る
        └─────────────────────────────────────────────┘
```

| 名前 | 時計が動く間 |
| --- | --- |
| `entry` | 要素が画面に入り始めてから、全部入りきるまで |
| `exit` | 要素が画面から出始めてから、完全に出るまで |
| `contain` | 要素が画面の中に収まっている間（要素が画面より大きければ、画面を覆っている間） |
| `cover` | 要素が少しでも見え始めてから、完全に消えるまで（**既定**） |
| `entry-crossing` / `exit-crossing` | 要素の端が、画面の端を横切る間（通常は使わなくてよい） |

名前の後ろに%を付けて、さらに絞れる。

```css
animation-range: entry 0% entry 100%;     /* 入ってくる間だけ */
animation-range: contain 0% contain 100%; /* 収まっている間だけ */
animation-range: cover 0% cover 100%;     /* 見えている間ずっと（既定と同じ） */
animation-range: entry 25% cover 50%;     /* entryの25%から、coverの50%まで */
```

迷ったら、まず `cover`（既定）で動かし、動きが早すぎる・遅すぎるときに範囲を絞る。

## 5. コピーして使えるレシピ

いずれも、[examples/03-animation-timeline.html](examples/03-animation-timeline.html) に入っていて、Chromiumで確かめた（§9）。

### A. 読み進めバー（ページ全体の進み具合）

```css
@keyframes grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }
.progress {
  position: fixed; top: 0; left: 0; width: 100%; height: 6px;
  transform-origin: 0 50%;
  animation: grow auto linear both;
  animation-timeline: scroll(root block);
}
```

`animation-timeline` は `animation`（まとめ書き）の**後ろ**に書く。前に書くと、まとめ書きが上書きして効かない。

### B. 本文が、入ってくる間に現れる

```css
@keyframes fade-in { from { opacity: 0; translate: 0 2rem } to { opacity: 1; translate: 0 0 } }
.card {
  animation: fade-in auto linear both;
  animation-timeline: view();
  animation-range: entry 0% entry 100%;
}
```

`both` を付けると、範囲の外でも最初と最後の状態が保たれる（出た後に消えない）。

### C. 固定した舞台を、物語全体で動かす

[03](03-wikidot-css-only.md) の最小例の形。章を全部入れた外枠に時計を付け、`sticky` の舞台がそれで動く。

```css
.story { view-timeline: --story block; }
.stage { position: sticky; top: 0; height: 100svh; }
.world {
  animation: cam 1ms linear both;
  animation-timeline: --story;
  animation-range: contain 0% contain 100%;
}
```

章 i（N章中）の位置は、進捗 i/(N−1)。keyframesの割合は、03の対応表に従う。

### D. 章の外にある要素を、その章の間だけ動かす

```css
.story { timeline-scope: --ch2; }          /* 共通の親で宣言 */
.ch2   { view-timeline: --ch2 block; }     /* 章2が通る間の時計 */
.lamp  {
  animation: lamp-on auto linear both;
  animation-timeline: --ch2;
  animation-range: cover 0% cover 100%;
}
```

見本では、章2が画面を通る間だけ、上の表示の色が変わる。

## 6. 地図の移動は flyTo、時計は animation-timeline

地図ライブラリの**カメラ（中心・倍率）はJavaScriptの中の状態**で、CSSのプロパティではない。
だから `animation-timeline` では動かせない。地図を別の場所へ動かすときは、`flyTo`（時間で進む、引いて移動して寄る動き）に任せるのがよい。
役割は次のように分ける。

| 動かすもの | 使うもの | 理由 |
| --- | --- | --- |
| 地図のカメラ移動 | `map.flyTo()` | 引く→移動→寄るの曲線を、ライブラリが作ってくれる |
| 章のカード・見出し・凡例の出入り | `animation-timeline`（レシピB） | CSSだけで足り、軽い |
| ページの進み具合バー | `animation-timeline`（レシピA） | 同上 |
| CSSだけの環境（Wikidot）の舞台移動 | レシピC（スクロール連動）、または§6.1（CSSだけの fly-to） | `flyTo` はJavaScriptなので使えない |

つまり、**地図の「移動」は章を切り替えた時に `flyTo` を1回呼ぶ。周りの飾りだけCSSの時計にする**。CSSの舞台なら、§6.1の方法で、CSSだけでも同じ動きが作れる。

```js
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const c = chapters[Number(e.target.dataset.i)];
    map.flyTo({ center: c.center, zoom: c.zoom, speed: 0.8, curve: 1.42 });
  }
}, { rootMargin: "-50% 0px -50% 0px" });
document.querySelectorAll(".step").forEach((el) => io.observe(el));
```

- `speed`（既定1.2）は移動の速さ、`curve`（既定1.42）は途中でどれだけ引くか。大きいほど大きく引く。MapLibreのドキュメントで確認した。
- `essential` を付けなければ、「視差を減らす」設定のとき、MapLibreは移動の動きを省く。付けると、設定に関係なく動く。**動きを省くほうが安全**なので、付けない。
- 章をまたいで素早くスクロールすると、`flyTo` が続けて呼ばれる。後の呼び出しが前を置き換えて、最後の章に向かうはずだが、**未確認**。
- 実装の流れは [04](04-html-js.md) の§3.4、MapLibreの公式の例は [02](02-references.md) のF。
- このコードは**動かして確かめていない（未確認）**。地図のタイルをネットワークから取るため、確認できる環境が必要。

### 6.1 CSSだけでも fly-to は作れる

地図ライブラリを使わず、CSSの舞台（`translate` と `scale`）を動かす場合は、**CSSだけで「時間で進む fly-to」が作れる**。
スクロール連動（レシピC）は「スクロール量に比例」する動きで、止めれば止まる。ここでは、章が切り替わったらあとは時間で進む。

しくみは3つ。

1. **章の番号を、スクロールで切り替える。** `@property` で整数の変数 `--idx` を登録し、`animation-timeline` で 0→N−1 に動かす。整数なので、章の中間で番号が切り替わる。
2. **番号ごとの行き先を、スタイルクエリで書く。** `@container style(--idx: 1) { … }` の中に、章1の行き先（`translate` と `scale`）を書く。これは普通の宣言なので、**`transition` が働き**、時間で進む。
3. **「引いて寄る」の山を、別の要素の `animation` で足す。** `transition` だけでは直線の移動になる。そこで、舞台を二重にし、内側に「途中で倍率が下がって戻る」`@keyframes` を付ける。章の番号が変わるたびに、`animation-name` を交互に切り替えて、再生を最初からやり直す。

```css
@property --idx { syntax: "<integer>"; inherits: true; initial-value: 0 }
@keyframes idx  { from { --idx: 0 } to { --idx: 3 } }
.story { animation: idx auto linear both;
         animation-timeline: view(); animation-range: contain 0% contain 100%; }

.cam { transition: translate 1.4s ease-in-out, scale 1.4s ease-in-out; }   /* 外側：行き先へ */
.dip { animation-duration: 1.4s; animation-timing-function: ease-in-out; } /* 内側：途中で引く */
@keyframes dip-a { 50% { scale: .35 } }
@keyframes dip-b { 50% { scale: .35 } }

@container style(--idx: 1) { .cam { translate: -12vmax 8vmax; scale: 2.4 } .dip { animation-name: dip-a } }
@container style(--idx: 2) { .cam { translate: 12vmax -12vmax; scale: 2.4 } .dip { animation-name: dip-b } }
```

動く見本: [examples/04-css-flyto.html](examples/04-css-flyto.html)。

- 行き先の式：舞台の中心からの地点のずれを P、倍率を s とすると、`translate = −s × P`。倍率を掛け忘れると、地点が中心に来ない（以前の見本はこの誤りで、章1以降の地点が画面の外にあった）。
- 今の見本は、ぼけを避けるため `translate`／`scale` ではなく `left`／`top`／`width`／`height` を動かす。考え方は同じ。
- 注意点:
  - 章を飛ばして一気にスクロールすると、番号が2つ進むことがある。このとき `animation-name` が前と同じになる場合があり、「引く」山が再生されない（位置の移動だけは起こる）。**この動きは未確認**。
  - 行き先は、各章の**絶対の位置**で書く（前の章からの差ではない）。
  - 「視差を減らす」設定のときは、`@media (prefers-reduced-motion: no-preference)` の外に出して、動きなしで最終の構図だけ見せる。
- 対応: スタイルクエリ（`@container style(--名前: 値)`）は、Chrome/Edge 111以降、Safari 18以降、Firefox 151以降。`animation-timeline` の対応（§8）と合わせて見ること。
- Wikidotの `[[module CSS]]` で `@property` や `@container` が通るかは**未確認**。

### 6.2 章を増減しても、割合を計算し直さない（ツール）

スクロール連動のカメラ（レシピC）は、`@keyframes` の%が「章の数」で決まるので、章を足すたびに全部の%が変わる。
`examples/tools/make_camera.py` は、**章のリストから、このCSSを作り直す**。

章のリスト（1行1章。「x y 倍率」、`#` 以降は注釈）:

```
0 0 1       # 章0 全体
-12 6 2     # 章1
14 -9 3     # 章2
0 0 1       # 章3
```

```
python3 -I examples/tools/make_camera.py chapters.txt --mode fly      # §6.1 の方式（時間で進む）
python3 -I examples/tools/make_camera.py chapters.txt --mode scrub    # レシピC の方式（スクロール量に比例）
```

`--box` を付けると、`translate`／`scale` の代わりに `left`／`top`／`width`／`height` で出す（地図や文字を大きく拡大するとき）。

- **fly**: 出力は `@container style(--idx:N)` の並びと、`--idx` の最大値（章の数−1）。%の計算はもともと要らず、章の行を足せば、行が1つ増えるだけ。
- **scrub**: 出力の中身は [make_keyframes.py](examples/tools/make_keyframes.py) と同じ。章の数に応じて、%と見出しの切り替えを計算し直す。
- 章の位置（x, y）と倍率は、数字を直接書く。地図の座標からの換算は、ツールの範囲外。
- 確かめた範囲: fly で6章のリストから作ったCSSを、§6.1の見本に差し込み、Chromium 158で全6章の行き先（位置・倍率・番号）が合うことを確かめた。scrubの出力は、既存の `make_keyframes.py` の出力と同じ形（動作は03の見本で確認済みの範囲）。
- 注意: 章の**HTML**（章の数だけ `<section>` を並べる）は、手で足す。ツールが作るのはCSSだけ。

## 7. 落とし穴

| 症状 | 原因・対処 |
| --- | --- |
| 動かない | `animation-timeline` を `animation` より前に書いた。後ろに書く |
| 名前の時計が使えない | 名前は付けた要素の子孫にしか見えない。共通の親に `timeline-scope` |
| 時間の指定が無視される | 仕様どおり。`animation-duration` と `animation-delay` は効かない。`auto` か、`1ms`（03の慣例） |
| 古いブラウザで崩れる | `@supports` で囲み、非対応なら静的な表示に落とす（下） |
| 動きが苦手な人に出てしまう | `@media (prefers-reduced-motion: no-preference)` で囲む |
| カクつく | `transform` と `opacity` だけを動かす。`top`・`width` は避ける |
| 文字が最初から隠れる | 動きの指定は `@supports` の中だけに書く。外で隠さない |

安全な囲み方（見本もこの形）:

```css
@media (prefers-reduced-motion: no-preference) {
  @supports ((animation-timeline: scroll()) and (animation-range: 0% 100%)) {
    /* ここに、スクロール連動の指定だけを書く */
  }
}
```

JavaScriptから判定するなら `CSS.supports("animation-timeline: view()")`（04の§4）。

## 8. 対応状況と、似て非なるもの

| 項目 | 状況 |
| --- | --- |
| スクロール連動アニメーション（この文書） | Chrome/Edge 115以降、Safari 26以降（02のE） |
| Firefox | 159で既定で有効になったとの報道あり。**自分では未確認**（02のE） |
| スタイルクエリ（§6.1で使用） | Chrome/Edge 111以降、Safari 18以降、Firefox 151以降 |
| スクロールトリガー（`timeline-trigger` など） | **別の仕様**。Chrome/Edge 146以降のみ（02のE） |

「スクロールトリガー」は、スクロール位置をきっかけに**時間で再生する**もの。この文書の「スクロールに合わせて動く」とは別物なので、混同しない。

## 9. 確かめた範囲

- 見本 `examples/03-animation-timeline.html` を、Chromium 158（Playwright、スマホ幅390×780）で確かめた。
  - 視差を減らさない設定: 読み進めバーが0→1に伸びる、本文が現れる、表示の色が章2の間だけ変わる。
  - 視差を減らす設定: 動きは出ず、本文もバーも表示も静的なまま。内容は全部読める。
- `examples/04-css-flyto.html`（§6.1）は、4章それぞれで目的の地点が表示されることを確かめた。
- Safari、Firefox、実機のiPhone、本物のWikidotでは**未確認**。
- Wikidotでは、CSSは `[[module CSS]]` で書く（03）。そこで `view-timeline` などが通るかは**未確認**。
- `animation-duration: 1ms` が必要かどうかは**未確認**（`auto` でも動くことは見本で確認）。

## 参考

[02-references.md](02-references.md) のD（スクロール連動アニメーションの資料）とE（対応状況）を参照。
MDNの `animation-timeline`、`animation-range` のページが、仕様の書き方の確認に向く。

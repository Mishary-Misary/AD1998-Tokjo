# HTML（JavaScript併用）でスクロールテリングを作る

自前のページ（GitHub Pages など）で、JavaScript を使って作る手順。

- 最小例：[examples/02-html-js.html](examples/02-html-js.html)（ライブラリなし。ファイルをブラウザで開けば動く）
- 実作品：[東京事変のHTML版](../tokyo-incident-map/)（MapLibre GL JS による地図。`app.js` が中心）

> **確かめた範囲**：最小例は Chromium で、スマホ幅、章ごとのスクロール、「視差を減らす」設定の有無を確かめた。Scrollama・GSAP・MapLibre を使う断片は、**この資料室では実行していない（未検証）**。Safari、Firefox、実機も未確認。

---

## 0. 方法の選び方

| 方法 | 仕組み | 向く場面 | 注意 |
| --- | --- | --- | --- |
| ① 素のJS：`IntersectionObserver` ＋ `sticky` | 章が画面の中央に来たら状態を切り替える（②きっかけ） | 章ごとの切り替え、地図の `flyTo` | 動きは時間で進む。スクロール量には比例しない |
| ② ライブラリ：Scrollama | ①を使いやすくした薄い包み | 章の入退場、章内の進み（0〜1）がほしい時 | polyfill は同梱されない。更新状況を確認 |
| ③ 素のJS：スクロール量から計算 | `scroll` → `requestAnimationFrame` で、進行度を毎コマ計算（③連動） | カメラを連続的に動かす（東京事変の方式） | 計算を軽く保つ |
| ④ ライブラリ：GSAP ScrollTrigger | `scrub`（連動）、`pin`（貼り付け） | 複雑な連動を、細かく制御 | ライセンスと容量を確認 |
| ⑤ CSS のスクロール連動をそのまま使う | [03](03-wikidot-css-only.md) と同じ。JSは補助 | 軽さと滑らかさ（メインスレッド外で動く） | 古い環境用の代替が要る |

迷ったら、**①で作り始め、足りない所だけ③か⑤を足す**。

## 1. 最小例の読み解き（①）

[02-html-js.html](examples/02-html-js.html) は、次の4つでできている。

### 1.1 貼り付けと重ね（CSS）

```css
.stage { position: sticky; top: 0; height: 100svh; }
.story { margin-top: -100svh; }      /* 文章を舞台に重ねる */
.step  { height: 100svh; display: flex; align-items: flex-end; }
```

CSS版と同じ。HTMLでは、`<main>` や `<section>` など、意味のある要素で書ける。`.story` を `pointer-events: none` にして、カードだけ `auto` に戻すと、重ねた文章の下の舞台も触れる。

### 1.2 章の検出（IntersectionObserver）

```js
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) activate(e.target); });
}, { rootMargin: "-50% 0px -50% 0px", threshold: 0 });
```

- `rootMargin` で、監視する領域を「画面の中央の細い線」にする。この線に触れた章が「今の章」。
- 章が画面の高さ（100svh）なら、「章が画面の中央を越えた」瞬間に切り替わる。
- `scroll` イベントを直接見るより、軽い。Scrollama も同じ仕組みを使っている。

### 1.3 状態の反映（CSS変数）

```js
stage.style.setProperty("--zoom", d.zoom);
```

章の `data-*` 属性（座標、倍率、色、見出し）を読んで、舞台のCSS変数を書き換える。**見た目の変化と補間は CSS の `transition` に任せる。** JS側に、アニメーションの計算を書かなくてよい。

```css
.world { translate: calc(var(--x) * 1%) calc(var(--y) * 1%); scale: var(--zoom);
         transition: translate 1.1s cubic-bezier(.55,0,.2,1), scale 1.1s cubic-bezier(.55,0,.2,1); }
```

章のデータを `data-*` に書く作りにすると、**章を足すのは HTML を1ブロック足すだけ**になる。

### 1.4 連続量（進行バー）

```js
addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
```

- `scroll` では、**値を書くだけ**にして、実際の更新は `requestAnimationFrame` に回す（1コマに1回に間引く）。
- `passive: true` は、「このハンドラは、スクロールを止めない」という宣言。スクロールの滑らかさを保つ。

### 1.5 視差を減らす設定

```css
@media (prefers-reduced-motion: reduce) { .world, .dot, .card { transition: none; } }
```

切り替えそのものは起こる（状態は変わる）が、補間は無くなる。JSで動きを作る時は、`matchMedia("(prefers-reduced-motion: reduce)")` で判定する（W3C の SCR40）。

## 2. Scrollama で書く場合（未検証）

最小例の「章の検出」を、Scrollama に置き換えるとこうなる。

```html
<script src="https://unpkg.com/scrollama"></script>
<script>
  const scroller = scrollama();
  scroller
    .setup({ step: ".step", offset: 0.5 })      // 画面の高さの50%の位置で検出
    .onStepEnter(({ element, index, direction }) => activate(element));
  addEventListener("resize", scroller.resize);   // リサイズ後に位置を測り直す
</script>
```

- API の名前は、公式の README（[02](02-references.md) の C）にもとづく。**このリポジトリでは動かしていない。**
- 章内の進み（0〜1）がほしければ、`progress: true` を足して `onStepProgress` を使う。
- 貼り付けは、Scrollama の旧機能ではなく、CSS の `sticky` を使う（公式が推奨）。
- polyfill は同梱されない。古いブラウザに対応するなら、自分で足す。
- 依存を増やさず済むなら、最小例の `IntersectionObserver` で足りることが多い。

## 3. 連続的なカメラ（③）：東京事変のHTML版

東京事変は、地図のカメラを、スクロール量に連動して連続的に動かしている（`tokyo-incident-map/app.js`）。要点だけ。

### 3.1 スクロール量を「章の番号＋区間内の進み」にする

`scrollProgress()` が、画面の中央の位置から、小数の章番号を返す。

```js
const raw = (y - centers[i]) / (centers[i + 1] - centers[i]);   // 章iと章i+1の間の進み 0〜1
return i + smooth(clamp((raw - 0.15) / 0.7, 0, 1));              // 前後15%は止め、間だけ動かす
```

- `smooth(t) = t·t·(3−2t)`（easing）。**止まる区間を作る**（[01](01-know-how.md) §3.2）。
- 章の中心位置 `centers` は、`measure()` で**先に測って保存**する。スクロールのたびに `offsetTop` を読まない。
- 画面のリサイズや、レイアウトの変化があったら、`measure()` を呼び直す。

### 3.2 カメラの補間とならし

```js
current = current + (target - current) * (1 - Math.pow(0.86, elapsed / 16.7));
```

- マウスホイールの段階的な入力を、指数的にならす。コマ時間 `elapsed` を使うので、60Hz でも 120Hz でも、見た目の速さが同じ。
- ずれが小さければ（0.002未満）、目標にぴたりと合わせて、無駄な描画を止める。
- `dirty` フラグで、「状態が変わった時だけ」描き直す。静止中は、点のまたたきだけなので、描画を半分の頻度にする。

### 3.3 地図ライブラリの使い方

- 地図は `position: fixed` で全面に置き、文章を `z-index` で上に重ねる。
- カメラは、`map.jumpTo({ center, zoom })` で毎コマ置く。`flyTo`（時間で進む）ではなく、**自分で補間した値を置く**ので、スクロールに追従する。
- 「引いて・移動して・寄る」は、van Wijk & Nuij の smooth zoom の曲線を使っている（`app.js` の該当コメントを参照）。
- 描画の重い層（約100万点）は、WebGL のカスタムレイヤ（`points-layer.js`）で描いている。

### 3.4 `flyTo` で足りる場合

章ごとに「その場所へ飛ぶ」でよければ、①の最小例の `activate()` の中で、`map.flyTo({ center, zoom })` を呼ぶだけでよい（MapLibre の公式の例 [02](02-references.md) の F）。実装が圧倒的に簡単。連続的な動き（スクロール量に比例）が要るかどうかで選ぶ。

**地図の移動は、まず `flyTo` を選ぶ**（東京事変のようにスクロール量に比例させる必要がなければ）。`flyTo` の速さ・曲線の指定と、CSSの時計との使い分けは [05](05-animation-timeline.md) の§6。

## 4. CSSのスクロール連動を、HTMLで使う（⑤）

[03](03-wikidot-css-only.md) と同じCSSがそのまま使え、JavaScript は「対応していない環境用の代替」に回せる。

```js
const native = CSS.supports("animation-timeline: view()");
if (!native) { /* 最小例の IntersectionObserver 方式で、章ごとに状態を切り替える */ }
```

- Chrome の解説は、`@supports` で `animation-timeline` と `animation-range` の両方を確かめ、polyfill は使わず、必要なら `IntersectionObserver` の代替を書くことを勧めている。
- 代替では、**内容を先に隠さない**。スクリプトが動いた後にだけクラスを付けて隠す（スクリプトが失敗しても読める）。
- 動きは、そもそも「視差を減らす」の設定で切る。
- 上のコード片は、この資料室では実行していない（未検証）。

## 5. 性能

- スクロールの中では、**測らない・重い計算をしない**。位置は先に測り、`requestAnimationFrame` で1コマ1回にする。
- 動かすのは `transform`／`translate`／`scale`／`opacity` に絞る。
- `will-change` は、動く要素だけに、必要な時だけ。多用するとメモリを食う。
- 重い描画（大量の点）は、WebGL や Canvas に任せ、DOM の要素にしない。
- リサイズ時は、デバウンスして、測り直す（連続して来る）。
- 「静止中に何も描かない」ようにすると、端末が熱くならない。

## 6. アクセシビリティ

- 文章は、**普通のHTMLの文章**として残す。動きが無くても、全部読める。
- 図に `role="img"` と `aria-label` を付ける（最小例）。長い説明は、本文に書く。
- 「視差を減らす」を尊重する（§1.5）。
- キーボード操作：章への移動リンク（目次）を置く。東京事変は、章の点ナビ（`#dots`）から `scrollIntoView` で移動できる。
- 自動で動くもの（点滅など）は、止められるようにするか、控えめに。

## 7. つまずきやすい点

| 症状 | 確認すること |
| --- | --- |
| 章の切り替えが早い／遅い | `rootMargin` の％（画面中央なら `-50% 0px -50% 0px`）。章の高さが画面の高さと合っているか。 |
| スマホで動きがずれる | `vh` ではなく `svh`。アドレスバーの出入りで、`vh` が変わる。（Scrollama の解説にも、`vh` を避ける注意がある。） |
| 貼り付かない | 祖先の `overflow` 指定。`position: sticky` の祖先に、`overflow: hidden` などがないか。 |
| リサイズで位置がずれる | `measure()`（または Scrollama の `resize()`）を呼び直す。 |
| 開き直した時に、状態が初期のまま | 読み込み時に、今のスクロール位置から状態を決める（最小例は `activate(steps[0])` で初期化。位置から決めるなら、IntersectionObserver の最初の通知を待つ）。 |
| ローカルで、外部ファイルが読めない | `file://` で開くと、`fetch` や一部のAPIが動かない。`python -m http.server 8000` で配信して開く。 |
| 公開後にファイルが404 | GitHub Pages は `/リポジトリ名/` 以下で配信される。`/` から始まるパスは使わず、相対パスにする。 |

## 8. 動作確認の方法

### 8.1 手で確かめる
- スマホ幅（開発者ツールの端末表示）とPC幅で、上から下まで。
- OSの「視差を減らす」をオンにして、もう一度。
- 途中から開く（再読み込み、アンカー）。

### 8.2 自動で確かめる（Playwright）

この資料室の最小例は、次のように確かめた。

```python
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 780}, reduced_motion="no-preference")
    page = ctx.new_page(); page.goto("file:///…/02-html-js.html")
    for i in range(4):
        page.evaluate("i => scrollTo(0, innerHeight * i + 5)", i)
        page.wait_for_timeout(1400)                    # transition が終わるのを待つ
        print(page.evaluate("document.getElementById('hud').textContent"))
```

- `reduced_motion="reduce"` に変えると、設定オンの状態で確かめられる。
- CSSのスクロール連動は、`document.getAnimations()` の `timeline` が `ViewTimeline` になっているかで、効いているか分かる。

## 9. 公開（GitHub Pages）

- このリポジトリは `main` の直下を公開している。作品はフォルダに分け、相対パスで参照する。
- 新しい作品は、ルートの `README.md` の表と、ルートの `index.html` に足す。
- 外部の地図タイルや CDN を使う時は、ライセンスと利用規約（出典の表示など）を確認する。

## 10. 未確認のまとめ

- Safari、Firefox、iPhone実機での、最小例と東京事変HTML版の動作
- Scrollama、GSAP、MapLibre の断片コード（この資料室では実行していない）
- §4 の「CSSのスクロール連動＋JS代替」の組み合わせ

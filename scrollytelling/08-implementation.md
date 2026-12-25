# スクロールテリングの実装：方式・案・落とし穴（2026-12-25 調査）

## 結論
- Wikidot（JavaScriptなし）でも、カウントアップ・経路の伸び・コマ送り・前後比較・黒塗り開示はCSSだけで作れる見込み。素のHTMLでは Chromium 159 で動作を確認した。**Wikidot実機は未確認**。
- 自前のサイトなら、固定は `position: sticky`、切り替え検知は Scrollama か IntersectionObserver が定番。
- [05](05-animation-timeline.md)・[06](06-animation-ideas.md)の内容（`animation-timeline`、CSSだけのfly-to、flyTo）はここでは繰り返さない。

## 1. 方式の選び方

| 方式 | 動き | 対応 | Wikidot | 向く場面 |
| --- | --- | --- | --- | --- |
| CSSスクロール連動 | スクロール量に比例、戻すと巻き戻る | Chrome 115 / Safari 26 / Firefox 159 | 使える見込み | 地図、線、数字 |
| CSSスクロールトリガー | きっかけで時間再生 | Chrome 146のみ | 頼れない | 装飾だけ |
| scroll-stateクエリ | 貼り付いた等の状態で変化 | Chrome 133のみ | 頼れない | 装飾だけ |
| JS監視（Scrollama等） | 段落の出入りで任意の処理 | 広い | 本文では不可（[[html]]は別iframe） | 地図ライブラリ、動画 |
| GSAP ScrollTrigger | 固定・scrub・細かい制御 | 広い | 同上 | 凝った一品もの |

対応版は @mdn/browser-compat-data 8.1.14 による。[05](05-animation-timeline.md)で未確認だった Firefox 159 は、このデータでも対応になっている。

## 2. 案（CSSだけ・動作確認済みの5つ）

| 案 | しくみ | 作品での使いどころ |
| --- | --- | --- |
| 件数のカウントアップ | `@property` の整数を動かし `counter()` で表示 | 被害件数。地図のWikidot版で「なし」だった機能 |
| 経路が伸びる | 線の `scale` を 0→1 | 路線、拡散の方向 |
| コマ送り | 横並びの絵を `steps()` で切り替え | 監視映像、観測網の変化 |
| 前後の比較 | 上の層の `clip-path: inset()` を開く | 災害前後の街 |
| 寄って黒塗りを外す | `scale` と色の変化 | 報告書の開示 |

- 経路は直線の見本。曲がった経路は、`clip-path` で地図画像を順に見せる案がある（未確認）。
- 非対応の環境と「動きを減らす」設定では、完成形が静止表示される。
- `@property` がWikidotを通るかは未確認。通らないと、数字が出ない可能性がある。

### 見本とソース

- [examples/05-css-scroll-ideas.html](examples/05-css-scroll-ideas.html)：ブラウザで開くと動きを確認できる（素のHTML）
- [examples/wikidot-scroll-ideas.txt](examples/wikidot-scroll-ideas.txt)：Wikidot用の貼り付けソース（**Wikidot実機は未確認**）

## 3. 案（公開コードがあるもの・自前サイト向け）

| 案 | 参考 |
| --- | --- |
| SVGの線を描く | [scroll-svg](https://github.com/danrdt/scroll-svg) |
| 連番画像をcanvasで送る | [canvas-scroll-clip](https://github.com/m5kr1pka/canvas-scroll-clip) |
| 動画をスクロールで送る | [scrolly-video](https://www.npmjs.com/package/scrolly-video) |
| 本文の一部に寄る・強調する | [closeread](https://github.com/qmd-lab/closeread) |
| 地図の移動後にゆっくり回す、章の自動送り | [mapbox/storytelling](https://github.com/mapbox/storytelling) |

## 4. 落とし穴

| 症状 | 対処 |
| --- | --- |
| stickyが効かない | 祖先の `overflow` を疑う。`hidden` や `auto` があるとそこに張り付く |
| スマホで段落の位置が跳ねる | `vh` を避け、Scrollamaの offset はpxで指定 |
| `dvh` でがたつく | スクロール中に大きさが変わる。舞台は `svh` が無難 |
| 動きが重い | `transform` と `opacity` を中心にする |
| scroll-timeline の polyfill | Chromeの手引きは使わないよう指示 |
| 動画が止まる・重い | 全フレームをキーフレームにする。iOSの省電力モードに注意 |
| 酔う | 視差を控え、`prefers-reduced-motion` に対応 |
| 黒塗りが外れないまま | 既定の見た目を「完成形」にする（今回の試作で起きた） |

## 5. 研究で分かっていること
- McKenna らの実験では、スクロール式・ステップ式が静的な記事より好まれたが、両者の没入度に有意差はなかった。
- Zhi らの実験では、理解の課題はスライド式のほうが縦スクロールより良かった。
- どちらもPCでの実験。原論文は未取得で、[Distillのまとめ記事](https://distill.pub/2020/communicating-with-interactive-articles/)経由。
- 古典は Mike Bostock「[How To Scroll](https://bost.ocks.org/mike/scroll/)」（2014）。標準のスクロールを奪わないことを勧める（要約で確認、原文は未保存）。

## 未確認
- 実際のWikidot、Safari、Firefox、実機iPhone。
- 日本語の制作記録はほとんど見つからなかった。

## 06の訂正
[06](06-animation-ideas.md)の「研究例では移動に1.5秒」は誤り。出どころは研究ではなく、実装の解説ページ。

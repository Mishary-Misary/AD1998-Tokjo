# スクロールテリング資料室

スクロールで画面が動く表現（スクロールテリング）を作るための、ノウハウ・参考資料・実装手順をまとめた資料室。

このリポジトリの [東京事変 災害拡散の記録](../tokyo-incident-map/) は、同じ地図を**2通りで実装**している。

| 実装 | 場所 | 使うもの |
| --- | --- | --- |
| HTML版 | [tokyo-incident-map/](../tokyo-incident-map/) | JavaScript、MapLibre GL JS |
| Wikidot版 | [tokyo-incident-map/wikidot/](../tokyo-incident-map/wikidot/) | CSSだけ（`[[module CSS]]`） |

この2つを作った経験を一般化したのが、この資料室。

## 読む順番

| 文書 | 内容 | こんなとき |
| --- | --- | --- |
| [01-know-how.md](01-know-how.md) | しくみの種類、型、設計のコツ、スマホ・アクセシビリティ、落とし穴 | まず全体をつかみたい |
| [02-references.md](02-references.md) | 参考資料集（歴史、実装解説、ライブラリ、仕様、対応状況、地図、アクセシビリティ） | 一次資料に当たりたい |
| [03-wikidot-css-only.md](03-wikidot-css-only.md) | Wikidot・CSS完結の実装手順。最小例つき | SCP財団Wikiに載せたい |
| [04-html-js.md](04-html-js.md) | HTML（JavaScript併用）の実装手順。最小例つき | 自前のページ・地図で作りたい |
| [05-animation-timeline.md](05-animation-timeline.md) | `animation-timeline` の使い方。時計の種類、範囲、レシピ、地図の移動（`flyTo`）との使い分け、CSSだけの fly-to | 「スクロールで動く」CSSの中身が知りたい |

どちらで作るか迷ったら、次の表で選ぶ。

| 条件 | Wikidot・CSS完結 | HTML + JS |
| --- | --- | --- |
| 載せる場所 | Wikidotのページ | 自分のサイト（GitHub Pagesなど） |
| JavaScript | 使えない | 使える |
| 動きの時計 | スクロール量そのもの（連動） | 章の切り替え（きっかけ）でも、スクロール量でも |
| 対応ブラウザ | 新しめのブラウザのみ。古い環境は静的な表示に落ちる | 古い環境にも合わせやすい |
| 向く表現 | 決まった道筋を行き来する演出 | 地図ライブラリ、分岐、計算を伴う演出 |

## 動く最小例

[examples/](examples/) に置いてある。どれもサーバなしで、ファイルをブラウザで開けば動く。

| ファイル | 内容 |
| --- | --- |
| [examples/wikidot-minimal.txt](examples/wikidot-minimal.txt) | Wikidotに貼れる最小のソース（4章、CSSだけ） |
| [examples/01-css-only.html](examples/01-css-only.html) | 上のソースを、ブラウザで確かめられる形に変換したもの（生成物） |
| [examples/02-html-js.html](examples/02-html-js.html) | HTML + JavaScript の最小例（ライブラリなし） |
| [examples/03-animation-timeline.html](examples/03-animation-timeline.html) | `animation-timeline` のレシピ集（読み進めバー、カードの出現、章に合わせた点灯） |
| [examples/04-css-flyto.html](examples/04-css-flyto.html) | CSSだけの fly-to（引いて・動いて・寄る）。章が切り替わると時間で進む |
| [examples/tools/make_camera.py](examples/tools/make_camera.py) | 章のリストから、カメラ移動のCSSを作る（fly-to方式と、スクロール連動方式。章の増減に対応） |
| [examples/tools/make_keyframes.py](examples/tools/make_keyframes.py) | 章の数と構図から keyframes を作る |
| [examples/tools/wikidot_to_html.py](examples/tools/wikidot_to_html.py) | `wikidot-minimal.txt` を簡易変換して `01-css-only.html` を作る |

`01-css-only.html` は Wikidot の実際の変換ではなく、簡易な模擬。**本物のWikidotで貼って確かめるまでは、動作は「未確認」と考えること。**

## 確かめた範囲

- `examples/03-animation-timeline.html` と `examples/04-css-flyto.html` も同じ条件（Chromium 158）で確かめた。詳細は [05](05-animation-timeline.md) の§9。
- 最小例2つは、Chromium（Playwright）で、スマホ幅（390×780）、章ごとのスクロール、「視差を減らす」設定の有無を確かめた。
- Safari、Firefox、実機のiPhone、本物のWikidotでは確かめていない。該当する記述には「未確認」と書いてある。
- 参考資料のURLは調査時点（2026年12月）に開いたもの。内容は変わりうる。

## このフォルダのURLについて

`scrollytelling/index.html` は、以前の公開URL（`/scrollytelling/`）から地図へ飛ばす転送ページ。消すと古いリンクが切れるので残している。文書は GitHub のリポジトリ上で読む前提で、公開ページ（GitHub Pages）には載せていない。

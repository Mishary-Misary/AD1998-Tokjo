# スクロールテリング資料室

スクロールに合わせて画面が変わるページの、作り方と動く見本を置く。
題材は[東京事変 災害拡散の記録](../tokyo-incident-map/)で、同じ地図を [HTML版](../tokyo-incident-map/)と [Wikidot版](../tokyo-incident-map/wikidot/)の2通りで作った経験が元になっている。

## どちらで作るか

- **SCP財団Wikiに載せる**：JavaScript は使えない。[03（Wikidot・CSS）](03-wikidot-css-only.md)へ。
- **自分のサイトに載せる**：[04（HTML + JavaScript）](04-html-js.md)へ。

## 見本

どれもサーバなしで開ける。中身は東京事変の4章（本文と地点はこのリポジトリの公開データ）。

| ファイル | 見られるもの |
| --- | --- |
| [wikidot-minimal.txt](examples/wikidot-minimal.txt) | Wikidot に貼るソース。CSS だけで、地図がスクロールに連動する |
| [01-css-only.html](examples/01-css-only.html) | 上のソースをブラウザ用に簡易変換したもの（生成物） |
| [02-html-js.html](examples/02-html-js.html) | JavaScript で章を検出して切り替える |
| [03-animation-timeline.html](examples/03-animation-timeline.html) | `animation-timeline` のレシピ3つ |
| [04-css-flyto.html](examples/04-css-flyto.html) | CSS だけの fly-to。章が変わると時間で飛ぶ |

02〜04 は、見た目を [common.css](examples/common.css) で共有する。各ファイルに残るのは、その回の技法だけ。

道具は [examples/tools/](examples/tools/)。[camera-editor.html](examples/tools/camera-editor.html)（構図をドラッグで決める）、`make_camera.py` と `make_keyframes.py`（章の構図から CSS を作る）、`make_map.py`（[svgkit](../Japan_map_svg/svgkit/) の出力から見本の地図を作る）、`wikidot_to_html.py`（簡易変換）。

## 記事テンプレートに組み込む

[wikidot-article.txt](examples/wikidot-article.txt) は、見本を記事テンプレート（帝都経済テーマ）に入れた全文。テンプレートは [article-template.txt](examples/article-template.txt)。見本やテンプレートを直したら作り直す（`examples/` で実行）。

```
python3 -I tools/make_article.py article-template.txt wikidot-minimal.txt wikidot-article.txt
python3 -I tools/wikidot_preview.py wikidot-article.txt wikidot-article.preview.html \
    --base https://cdn.jsdelivr.net/gh/SCP-CN-Tech/sigma9/sigma9.css
```

[wikidot-article.preview.html](examples/wikidot-article.preview.html) は模擬表示。標準テーマと記事テーマの CSS を外部から読むので、ネットワークが必要。Wikidot の変換そのものではない。

## 文書

| 文書 | 中身 |
| --- | --- |
| [01-know-how.md](01-know-how.md) | しくみの種類、型、設計のコツ、落とし穴 |
| [02-references.md](02-references.md) | 参考資料 |
| [03-wikidot-css-only.md](03-wikidot-css-only.md) | Wikidot・CSS だけで作る手順 |
| [04-html-js.md](04-html-js.md) | HTML + JavaScript で作る手順 |
| [05-animation-timeline.md](05-animation-timeline.md) | `animation-timeline` の使い方 |
| [06-animation-ideas.md](06-animation-ideas.md) | 演出の案 |
| [07-camera-editor.md](07-camera-editor.md) | カメラ位置エディタ |
| [08-design.md](08-design.md) | 見本の見た目の決まり（6つのデザインシステムとの対応） |

## 確かめた範囲

- 確かめたのは Chromium だけ。
- 地図を3層にしたので、以前より重い。CPUを絞った測定で、ときどきコマが遅れる（[03 の§8](03-wikidot-css-only.md)）。
- **本物の Wikidot、Safari、Firefox、実機のスマホは未確認。**

`scrollytelling/index.html` は、旧URLから地図へ飛ばす転送ページなので消さない。

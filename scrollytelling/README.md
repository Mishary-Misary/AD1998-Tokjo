# スクロールテリング資料室

スクロールに合わせて画面が変わるページの、作り方と動く見本を置く。
題材は[東京事変 災害拡散の記録](../tokyo-incident-map/)で、同じ地図を [HTML版](../tokyo-incident-map/)と [Wikidot版](../tokyo-incident-map/wikidot/)の2通りで作った経験が元になっている。

## どちらで作るか

- **SCP財団Wikiに載せる**：JavaScript は使えない。[03（Wikidot・CSS）](03-wikidot-css-only.md)へ。
- **自分のサイトに載せる**：[04（HTML + JavaScript）](04-html-js.md)へ。

記事を書く人向けの手引きは [10（CSS 解説書）](10-article-css-guide.md)。

## 見本

どれもサーバなしで開ける。01と02は、[設計書](09-ui-design-spec.md)に沿った全画面・常時ダークの記事（東京事変の3章・13段落）。03〜05は技法だけの小さな見本。

| ファイル | 見られるもの |
| --- | --- |
| [wikidot-minimal.txt](examples/wikidot-minimal.txt) | Wikidot に貼るソース。CSS だけで、スクロールで段落が変わると、地図が次の地点へ飛ぶ |
| [01-css-only.html](examples/01-css-only.html) | 上のソースの模擬表示（生成物） |
| [02-html-js.html](examples/02-html-js.html) | JavaScript 版。段落を検出して切り替える。動きの切り替えと目次ダイアログつき |
| [guide-minimal.txt](examples/guide-minimal.txt) | 解説書の最小例。画像なしで動く3段落 |
| [03-animation-timeline.html](examples/03-animation-timeline.html) | `animation-timeline` のレシピ3つ |
| [04-css-flyto.html](examples/04-css-flyto.html) | CSS だけの fly-to。章が変わると時間で飛ぶ |
| [05-css-scroll-ideas.html](examples/05-css-scroll-ideas.html) | CSS だけの演出5案（カウントアップ、経路、コマ送り、前後比較、黒塗り開示） |
| [wikidot-scroll-ideas.txt](examples/wikidot-scroll-ideas.txt) | 上の5案の Wikidot 用ソース（実機は未確認） |

wikidot-minimal.txt と 02-html-js.html は生成物。[make_story.py](examples/tools/make_story.py) と、同じ場所の `story*.css`、`story.js` を直して作り直す。

```
cd examples
python3 -I tools/make_story.py                     # node が必要
python3 -I tools/wikidot_preview.py wikidot-minimal.txt 01-css-only.html
```

ほかの道具：[camera-editor.html](examples/tools/camera-editor.html)（構図をドラッグで決める）、`make_camera.py` と `make_keyframes.py`（章の構図から CSS を作る）、`make_map.py`（[svgkit](../Japan_map_svg/svgkit/) の出力から地図を作る）。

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
| [08-design.md](08-design.md) | 見本の実装と、設計書から外れた所 |
| [09-ui-design-spec.md](09-ui-design-spec.md) | UI設計書（値と決まりの正） |
| [11-implementation.md](11-implementation.md) | 実装方式の選び方、CSS だけの演出5案、公開コードのある案、落とし穴 |

## 確かめた範囲

- 確かめたのは Chromium だけ。
- `examples/05-css-scroll-ideas.html` は、Chromium 159（Playwright、390×780）で確かめた。
- CPUを4分の1に絞った画面なしの Chromium で、コマ間隔は中央値約17ms、95%点約30ms。
- **本物の Wikidot、Safari、Firefox、実機のスマホは未確認。**

`scrollytelling/index.html` は、旧URLから地図へ飛ばす転送ページなので消さない。

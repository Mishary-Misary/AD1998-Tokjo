# 東京事変 災害拡散の記録（埋め込み版）

[元の地図](../tokyo-incident-map/)を Wikidot の記事に埋め込み、**ページ全体の1本のスクロール**で動かす版。ヘッダー、地図と本文、関連記事、フッターがそのまま続く。

## しくみ

| フレーム | 役割 |
| --- | --- |
| `map.html` | 地図と状況パネル。親ページの `position:sticky` で画面に固定する |
| `story.html` | 本文。親が全体の高さを与えるので、ページと一緒に流れる |

`story.html` は `IntersectionObserver` で画面に映っている範囲を調べ、何章目かを `postMessage` で `map.html` に送る。親ページに JavaScript は要らない。2つのフレームは同じオリジン（GitHub Pages）に置く。

- 章の本文、地形、モデルは `../tokyo-incident-map/` から読む。`app.js` には、この版のための分岐が2か所ある。
- `story.css` は本文の見た目。元の `style.css` のカードと同じ値なので、片方を直したら合わせる。
- 1区画の高さ（画面1.25枚）は、`story-link.js` の `SCREENS_PER_UNIT` と `../page-css/tokyo-incident-embed.css` の `125svh` を揃える。
- 地図の高さは `100lvh`（URL欄などが引っ込んだ後の画面）。本文の区画は `125svh` のまま（開閉で長さが変わらないように）。

## ページCSSと貼り付け用ソース

CSSは [`../page-css/`](../page-css/) にある。貼り付け用は `../tokyo-incident-map/iframe-article.wikidot.txt`。章の数を変えたら、`tokyo-incident-embed.css` の `--tim-units`（章の数＋1）を直す。

## 制限

- 画面幅760px以下では、凡例を出さない（本文フレームが上に重なって押せないため）。
- 章ナビの点は出さない。
- 親ページの要素に `overflow:hidden` / `auto` を付けると、地図が固定されない。

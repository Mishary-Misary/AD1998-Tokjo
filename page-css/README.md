# Wikidot ページ用CSS

`[[module CSS]]` に直接書いていたページCSSを、ここに置く。**直す場所はこのフォルダのCSS。** push すると GitHub Pages 経由で反映される（キャッシュのため、数分〜10分ほど遅れることがある）。Wikidot 側のソースは貼り直さなくてよい。

| ファイル | 内容 |
| --- | --- |
| `exp-0077.css` | 記事テンプレート（帝都経済テーマの読み込み、ヘッダー、本文欄、関連記事、フッター） |
| `tokyo-incident-embed.css` | 地図の埋め込み（固定の地図と流れる本文）。`exp-0077.css` の後に読む |
| `exp-0077.wikidot.txt` | テンプレートだけの貼り付け用ソース |
| [`../tokyo-incident-map/iframe-article.wikidot.txt`](../tokyo-incident-map/iframe-article.wikidot.txt) | 地図を埋め込んだ貼り付け用ソース |

Wikidot での読み込み（`[[include]]` は Wikidot のページしか読めないので、`@import` を使う）：

```
[[module css]]
@import url(https://mishary-misary.github.io/AD1998-Tokjo/page-css/exp-0077.css);
[[/module]]
```

- 既存のルールがあるので、セレクタの詳しさに注意する（Sigma-9 に勝つには `#page-content` を付ける）。
- `scrollytelling/examples/article-template.txt` は別の見本用で、ここを直しても変わらない。

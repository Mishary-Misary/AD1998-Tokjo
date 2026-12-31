# Wikidot ページ用CSS

`[[module CSS]]` に直接書いていたページCSSを、ここに置く。**直す場所はこのフォルダのCSS。** push すると GitHub Pages 経由で反映される（キャッシュのため、数分〜10分ほど遅れることがある）。Wikidot 側のソースは貼り直さなくてよい。

| ファイル | 内容 |
| --- | --- |
| `exp-0077.css` | 記事テンプレート（帝都経済テーマの読み込み、ヘッダー、トップバー、引き出し式サイドバー、評価モジュール、共有、関連記事、フッター） |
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

## テーマを直す時に守ること

- 帝都経済テーマの CSS は `#side-bar` と `#top-bar` を消し、代わりのナビを `[[include :scp-jp:theme:teito-keizai]]` で出す作り。CSS だけを読む場合は、`exp-0077.css` で標準のバーを戻す（消さない）。
- [カスタムテーマに関するポリシー](https://scp-jp.wikidot.com/custom-theme-policy)：評価モジュール、ツールバー、フッター、ライセンス表示、ログイン表示、Interwiki、クレジットモジュールは隠さない。幅320px以上で読めること。`!important` は必要な所だけ。
- [Rateモジュールデザインガイド](http://scp-jp.wikidot.com/rate-module-design-guide)：変えてよいのは見た目だけ。読み込んだ時から見えて押せること。文字は 12.8px 以上を目安にする。

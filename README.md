# AD1998-Tokjo

SCP財団Wiki日本語版の二次創作「1998年」カノン、とくに Tokjo（東京圏）まわりの制作物を置くリポジトリ。

## 作品

| フォルダ | 内容 | 公開ページ |
| --- | --- | --- |
| [tokyo-incident-map/](tokyo-incident-map/) | 東京事変の災害拡散を、スクロール地図で表現する | `/tokyo-incident-map/` |
| [tokyo-incident-map-v2/](tokyo-incident-map-v2/) | 上の地図の UI を作り直した版（本文とモデルは共有） | `/tokyo-incident-map-v2/` |
| [dark-map/](dark-map/) | 国土地理院ベクトルタイルのダーク地図（ズーム・移動つき。災害の表示なし） | `/dark-map/` |
| [dark-map/frames.html](dark-map/frames.html) | 表示範囲モック（記事に出す範囲を決め、必要な窓・詳細地図を判定する作業用） | `/dark-map/frames.html` |
| [scrollytelling/](scrollytelling/) | スクロールテリングの資料室（ノウハウ、参考資料集、Wikidot・CSS編、HTML編、最小例） | なし（GitHub上で読む） |

公開ページの一覧は、ルートの `index.html` に載せる。

## 構成と決まり

- 作品ごとにフォルダを分け、フォルダ内に `README.md`（確認方法・ファイル一覧・注意）を置く。
- 作品の設定資料（時系列、根拠、未決定の点）は、そのフォルダ内に置く。
- ページが外部ファイルを読むときは相対パスにする。GitHub Pages では `/AD1998-Tokjo/` 以下で配信されるため、`/` から始まるパスは使わない。
- 新しい作品を足したら、この表とルートの `index.html` に1行足す。
- `scrollytelling/` は、資料室（[README](scrollytelling/README.md)）。フォルダ直下の `index.html` は、旧URL（`/scrollytelling/`）から地図へ飛ばす転送ページなので、消さない。

## 公開（GitHub Pages）

1. Settings → Pages を開く
2. Source を「Deploy from a branch」、Branch を `main` / `/ (root)` にして保存
3. 数分後に https://mishary-misary.github.io/AD1998-Tokjo/ で表示される

無料の GitHub アカウントでは、公開リポジトリのみ Pages を利用できる。

## ライセンス

本リポジトリの内容は [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.ja) とする。原作・出典は各作品の資料とページ末尾を参照。地図タイルには国土地理院の利用規約が適用される。

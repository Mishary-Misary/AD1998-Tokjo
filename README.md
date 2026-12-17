# AD1998-Tokjo

SCP二次創作「1998年」カノンの「東京事変」（2017年12月17日）の災害拡散過程を、スクロール連動の地図で表現するモックアップ。

時系列と根拠は [scenario.md](scenario.md) を参照。

## 公開（GitHub Pages）

1. Settings → Pages を開く
2. Source を「Deploy from a branch」、Branch を `main` / `/ (root)` にして保存
3. 数分後に https://mishary-misary.github.io/AD1998-Tokjo/scrollytelling/ で表示される

無料の GitHub アカウントでは、公開リポジトリのみ Pages を利用できる。

## ローカルで確認

```
python -m http.server 8000
```

http://localhost:8000/scrollytelling/ を開く。PCとスマホの両方に対応（幅760px以下で、本文を画面下に置き、地図を上側に寄せる）。URL の末尾に `?debug` を付けると、進行度・ズーム・中心座標が表示される。動作が重い場合は `?density=0.3` のように指定すると事象の数を減らせる。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `scrollytelling/data/story.js` | 章の本文と時刻、表示範囲、拡散モデルの数値、区域、地名。**内容の編集はここ** |
| `scrollytelling/model.js` | 崩壊事象と融解域の生成 |
| `scrollytelling/data/terrain.js` | 海岸線と起伏のグリッド（`tools/make_terrain.py` で生成） |
| `scrollytelling/points-layer.js` | 数十万件の事象を描く WebGL レイヤ |
| `scenario.md` | 災害過程の仮案と根拠、未決定の点 |
| `scrollytelling/map-style.js` | 地図の配色と表示するレイヤ |
| `scrollytelling/app.js` | スクロール、カメラ移動、事象の描画 |
| `scrollytelling/style.css` | 画面の見た目。末尾の `@media` がスマホ用 |

## 注意

- 時刻の一部、事象の分布、拠点の名称と位置は仮案。事象の数は模式値。
- 地図は国土地理院最適化ベクトルタイル（試験公開）を利用。現在の地図なので、作中世界のインフラとは異なる。
- 圏央道と関東環状の線は、手入力の概略。

## ライセンス

本リポジトリの内容は [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.ja) とする。原作・出典は [scenario.md](scenario.md) とページ末尾を参照。地図タイルには国土地理院の利用規約が適用される。`data/terrain.js` の元データ（地球地図日本の海岸線、NOAA ETOPO1 の起伏）は各提供元の条件に従う（地球地図日本は非営利利用では出典明記）。

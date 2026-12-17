# AD1998-Tokjo

1998年「東京事変」の災害拡散過程を、スクロール連動の地図で表現するモックアップ。

## 公開（GitHub Pages）

1. Settings → Pages を開く
2. Source を「Deploy from a branch」、Branch を `main` / `/ (root)` にして保存
3. 数分後に https://mishary-misary.github.io/AD1998-Tokjo/scrollytelling/ で表示される

無料の GitHub アカウントでは、公開リポジトリのみ Pages を利用できる。

## ローカルで確認

```
python -m http.server 8000
```

http://localhost:8000/scrollytelling/ を開く。URL の末尾に `?debug` を付けると、進行度・ズーム・中心座標が表示される。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `scrollytelling/data/story.js` | 章の本文、表示範囲、事象の位置、地名。**内容の編集はここ** |
| `scrollytelling/map-style.js` | 地図の配色と表示するレイヤ |
| `scrollytelling/app.js` | スクロール、カメラ移動、事象の描画 |
| `scrollytelling/style.css` | 画面の見た目（PCのフルスクリーン想定） |

## 注意

- 時刻・本文・事象の位置と数はすべて仮のダミー。
- 地図は国土地理院最適化ベクトルタイル（試験公開）を利用。現在の地図なので、1998年以降にできた鉄道・道路や、合併後の市区町村界も表示される。地名ラベルのみ1998年時点の名称で独自に配置している。

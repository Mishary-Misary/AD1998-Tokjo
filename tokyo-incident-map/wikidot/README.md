# 東京事変 災害拡散マップ（Wikidot版・JavaScriptなし）

[スクロール地図](../README.md)を、Wikidot の本文だけ（`[[module CSS]]` と `[[div]]`）で近い形にしたもの。`[[html]]` も JavaScript の import も使わない。

- 作成日：2026-12-19
- 状態：**Chromium 158 でプレビューを確認済み。実際の Wikidot、Safari、Firefox は未確認**（下の「実サイトで確かめること」）
- 貼り付け用ソース：[`tokyo-incident-map.wikidot.txt`](tokyo-incident-map.wikidot.txt)（約125KB、うちCSSが約92KB）
- 見た目の確認用：[`preview.html`](preview.html)（同じソースを機械変換した、近似のWikidot枠つき。プレビュー専用）

## 結論

**近い形はできる。ただし「地図アプリ」ではなく「章ごとにカメラが動く、動かない地図の紙芝居」になる。**

地図を動かす仕掛けは、CSS のスクロール連動アニメーション（`view-timeline` と `animation-timeline`）だけで組んだ。操作できる地図（拡大・パン・約100万点の描画）は、JavaScript なしでは再現できない。

## しくみ

1. 25の章を、高さ100svhの区画として縦に並べる（`.x-ch`）。
2. 地図は `position:sticky` の固定ステージ（`.x-stage`）に置く。章の区画がその上をスクロールして通り過ぎる。
3. 章の列全体（`.x-story`）に `view-timeline:--story` をかけ、ステージ内の要素を `animation-range:contain 0% contain 100%` で動かす。進行度0〜1が、そのまま「章0〜24」になる。
4. 動かす対象と手段：

| 要素 | 手段 |
| --- | --- |
| カメラ（拡大・移動） | `.x-map` の `--z`（登録した数値）と `translate` を章ごとのキーフレームで補間。ラベルは `scale:calc(1/var(--z))` で文字の大きさを保つ |
| 点（崩壊事象） | 時間帯ごとに15の層に分けたSVG画像を、不透明度で順に出す。1点は `M x y h0` を丸い線端で描く（約10バイト） |
| 融解域 | 48頂点の `clip-path:polygon()` を章ごとにキーフレーム補間 |
| HUD（時刻・累計・直近・観測網） | 章ごとに1ブロック。不透明度で切り替え |
| 区域線・瓦礫・波・ラベル | 章の旗（`zones`、`rubble`、`sites` など）に応じて不透明度を切り替え |

点・融解域・累計件数は、元の `data/story.js` と `model.js` を Node で実行して作る（`tools/extract_data.js`）。累計件数は元の設計値と一致する（約1万／約19万／約27万／…／約192万）。

## 元の地図との対応

| 元の機能 | Wikidot版 |
| --- | --- |
| 国土地理院ベクトルタイル（道路・鉄道・市区町村界） | **なし**。海岸線と都県界を簡略化した1枚のSVG（約26KB） |
| 任意の拡大・パン | **なし**。章ごとに決めたカメラ（最大4.5倍）。閲覧者は操作できない |
| 約100万点をWebGLで描画 | 実際に生成した約104万点から**2,624点**を抽出（模式）。個々の点の出現時刻はなく、時間帯の層ごとに出る |
| 直近の点を光らせる・大きくする | **なし** |
| 融解域（360頂点） | 48頂点。章の間は線形補間 |
| 件数のカウントアップ | **なし**。章ごとの値を切り替えて表示。件数の帯は連続して伸びる |
| 点滅する終息前の点 | 層ごとまとめて点滅（時間アニメーション） |
| 章ナビ（ドット）、デバッグ表示、`?density` | **なし** |
| 章の本文・出典・拠点・区域線・瓦礫・波 | あり |

## 対応ブラウザと代替表示

- スクロール連動に対応：Chrome・Edge 115以降、Safari 26以降。Firefox は159（2026年10月27日）で既定有効になったとの報道がある（[InfoQ](https://infoq.com/news/2026/12/firefox-159-scroll-animations)）。ただし caniuse の表では155まで非対応のままなので、**未確認**。
- **非対応のブラウザ**：地図は動かず、全期間の分布図が固定表示され、章のカードが重なって出る。カードには時刻・累計・出典が入っているので、年表として読める（確認済み）。
- **「視差効果を減らす」ON**：カメラの拡大移動と波の動き、点滅だけ止まる。点の出現と融解域の変化は残る（確認済み）。

## 実サイトで確かめること（未確認）

試験ページ（`msr:blank-page` など）に貼って確かめる。

1. ソースの大きさ。**約125KB**。知見集では約84KBのページが通っているが、上限は確認していない。通らなければ、CSSを `component:` ページに分けて `[[include]]` する。
2. `[[module CSS]]` が `@property`、`@supports`、`@keyframes`、`mask-image`、`clip-path`、`view-timeline` をそのまま通すか。`&` と `!important` は使っていない（機械検査済み）。
3. 固定ステージ（`position:sticky`）が効くか。親の `#main-content` や `#page-content` に `overflow` があると効かない。テーマの上端が固定表示なら、`.x-root` の `--x-top` を上端の高さにする。
4. 空の `[[div]]`、`[[span class]]` が、意図どおりの空の要素・インライン要素になるか。
5. テーマ側の `p` や `div` の余白が、HUD やカードに入り込まないか（`.x-root p` は0にしてある）。
6. 本文の幅（サイドバーの右）に収まるので、全幅にはなっていない。全幅化はテーマ側の調整が要る。
7. iPhone：Safari 26未満の代替表示、`M x y h0` の点が描かれるか（Safariでの零長線分の描画）、スクロール中の重さ。
8. **メモリ**。点の層15枚と背景が、それぞれ画像として描かれる。画面の幅が390pxのスマホ（DPR 3）で重くならないか。重ければ、層の数を減らす（`tools/extract_data.js` の `SPLIT`）。
9. 章の切替位置。区画の高さを `100svh` で揃えているので、アドレスバーの出入りで最大1割ほどずれうる。各章の前後に余裕を持たせてあるが、実機では未確認。

## SCP-JP に載せるときの注意

- ステージはトップバー・サイドバー・フッター・ライセンス表記を隠さない（本文領域の中だけに置く）。サイトのガイドは作業時点の最新を公式で確認する。
- 地図データの出典（地球地図日本）、本文の出典と、CC BY-SA 3.0 の扱いはページ末尾に書いてある。ページ自体のライセンス表記はサイトの様式に合わせる。
- 点の数と位置、一部の時刻は**模式値・仮案**。設定の確定値として引用しない。

## 作り直し方

`tokyo-incident-map/` で実行する。

```
# 1. 元データを取る（地球地図日本。約13MB）
curl -o /tmp/japan.geojson https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson
# 2. 元の story.js / model.js から点・融解域・件数を取り出す
node wikidot/tools/extract_data.js
# 3. Wikidotソースを作る（依存: shapely）
python3 -I wikidot/tools/build_wikidot.py /tmp/japan.geojson
# 4. プレビューを作る
python3 -I wikidot/tools/make_preview.py
# 5. Chromium で、章ごとにスクロールして確かめる（依存: playwright）
python3 -I wikidot/tools/verify.py /tmp/shots
```

章の文面や時刻は `../data/story.js` を直して、2から順にやり直す。表示の旗（どの章で何を出すか）は `story.js` の各章の `nodes`、`rim`、`major`、`rubble`、`zones`、`sites`、`live`、`quiet` を使う。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `tokyo-incident-map.wikidot.txt` | Wikidotに貼るソース |
| `preview.html` | 近似のWikidot枠でのプレビュー（ソースを変換して作る） |
| `tools/extract_data.js` | 元モデルを実行し、点・融解域・件数・地点を `data.json` に出す |
| `tools/data.json` | 上の出力（約125KB） |
| `tools/basemap.py` | `japan.geojson` から海岸線・都県界のSVGパスを作る |
| `tools/build_wikidot.py` | CSS（キーフレーム）と本文を組み、ソースを出す |
| `tools/make_preview.py` | ソースを近似のWikidot枠のHTMLに変換する |
| `tools/verify.py` | Playwrightで章ごとの状態とスクリーンショットを確かめる |

## 出典

- 海岸線・都県界：地球地図日本（国土地理院）。[dataofjapan/land](https://github.com/dataofjapan/land) 経由で取得し、簡略化した。
- 設定・時系列：[scenario.md](../scenario.md) と同じ。
- Wikidot の制約の知見：「引き継ぎ：Wikidot・CSS・ページデザイン知見集」（Claude Doc）。

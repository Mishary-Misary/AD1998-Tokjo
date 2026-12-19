# 東京事変 災害拡散マップ（Wikidot版・JavaScriptなし）

[スクロール地図](../README.md)を、Wikidot の本文だけ（`[[module CSS]]` と `[[div]]`）で近い形にしたもの。`[[html]]` も JavaScript の import も使わない。

- 作成日：2026-12-19
- 状態：**Chromium 158 でプレビューを確認済み。実際の Wikidot、Safari、Firefox は未確認**（下の「実サイトで確かめること」）
- 貼り付け用ソース：[`tokyo-incident-map.wikidot.txt`](tokyo-incident-map.wikidot.txt)（約175KB、うちCSSが約135KB）
- 2026-12-19 追加：幹線鉄道・高速道路、地名の拡充（161件、重なり回避つき）、イージング付きカメラ、画面幅いっぱいへの全幅化（Sigma-9対応）。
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
| カメラ（拡大・移動） | `.x-map` の `--z`（登録した数値）と `translate` を章ごとのキーフレームで補間。ラベルは `scale:calc(1/var(--z))` で文字の大きさを保つ。章の間は keyframe ごとの `animation-timing-function` で加減速し、離れた章へは中間に引きの keyframe を挟む（下の「カメラ」） |
| 幹線鉄道・高速道路 | 1枚のSVG（`.x-net`）。章の旗で濃さを変える（災害後は薄く） |
| 地名 | 階層つき161件から、章ごとのカメラ位置で倍率・視野・重なりを見て選び、表示する章だけ不透明度で出す |
| 点（崩壊事象） | 時間帯ごとに15の層に分けたSVG画像を、不透明度で順に出す。1点は `M x y h0` を丸い線端で描く（約10バイト） |
| 融解域 | 48頂点の `clip-path:polygon()` を章ごとにキーフレーム補間 |
| HUD（時刻・累計・直近・観測網） | 章ごとに1ブロック。不透明度で切り替え |
| 区域線・瓦礫・波・ラベル | 章の旗（`zones`、`rubble`、`sites` など）に応じて不透明度を切り替え |

点・融解域・累計件数は、元の `data/story.js` と `model.js` を Node で実行して作る（`tools/extract_data.js`）。累計件数は元の設計値と一致する（約1万／約19万／約27万／…／約192万）。

## カメラ（イージングとズームの出入り）

- 章ごとに「止まる時間」（章の±0.18）と「動く時間」を分け、動く間の keyframe に `animation-timing-function` を置く。
- 隣の章へ直接動くときは `cubic-bezier(.55,0,.2,1)`（出だしゆっくり、着地を長く）。
- 2つの視点が離れていて、同じ倍率のままでは両方が見えない場合だけ、動く時間の中間に「引き」の keyframe を挟む（前半 ease-in、後半 ease-out）。引きの倍率は両方の範囲が見える倍率から求める（縦持ちで3か所、横長で3か所）。
- 画面の向きで2通り：縦長はカードを下に置く従来の構図（最大6倍）、横長（縦横比1:1以上）はカードを左下に置き、注目点を右上寄りに置く（0.55〜4.5倍）。
- 地図の箱は `min(100%, 125svh)` 四方。背景は箱の四方に25%ずつ足した150%の範囲に描き、四辺をぼかすので、横長でも引いても途切れない。

## 全幅化（Sigma-9）

SCP Wiki 系の Sigma-9 テーマは、本文を `#content-wrap{max-width:1040px}` と `#main-content{margin:0 2em 0 22em}` で細くし、`#page-content div{max-width:100%}` で中の幅も抑える。ページの `[[module CSS]]` に次を入れて上書きする（`#content-wrap #main-content` と二重のidで、テーマと同じ詳しさでも勝つようにした）。

- `#content-wrap{max-width:none}`、`#content-wrap #main-content{margin:0;padding:0;max-width:none}`：本文が画面幅いっぱいになる。
- 幅768px以上では、サイドバーを左端の固定ドロワーにたたむ（左端14pxだけ見え、ホバーかフォーカスで開く）。モバイル（767px以下）はテーマ標準の `:target` のドロワーをそのまま使う。
- `.x-ext`（150%の背景）だけ `#page-content .x-ext{max-width:none}` で `max-width:100%` に勝つ。これがないと背景が幅100%に切られる（プレビューで実際に起きた）。
- ヘッダー、トップバー、フッターは触らない。サイドバーは隠さずたたむだけ。

CSS の仕組みの解説は [CSS-GUIDE.md](CSS-GUIDE.md)。

## 元の地図との対応

| 元の機能 | Wikidot版 |
| --- | --- |
| 国土地理院ベクトルタイル（道路・鉄道・市区町村界） | 海岸線・都県界を簡略化した1枚のSVG（約27KB、四方に25%ずつ広げた範囲）。幹線鉄道（96本）と高速道路・主要国道（96本）は Natural Earth 10m を簡略化した別のSVG（約20KB）。**路線名は付けていない**。市区町村界は **なし** |
| 任意の拡大・パン | **なし**。章ごとに決めたカメラ（縦長は最大6倍、横長は最大4.5倍）。閲覧者は操作できない |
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

1. ソースの大きさ。**約175KB**（全幅化・道路鉄道・地名で約50KB増えた）。知見集では約84KBのページが通っているが、上限は確認していない。通らなければ、CSSを `component:` ページに分けて `[[include]]` する。
2. `[[module CSS]]` が `@property`、`@supports`、`@keyframes`、`mask-image`、`clip-path`、`view-timeline` をそのまま通すか。`&` と `!important` は使っていない（機械検査済み）。
3. 固定ステージ（`position:sticky`）が効くか。親の `#main-content` や `#page-content` に `overflow` があると効かない。テーマの上端が固定表示なら、`.x-root` の `--x-top` を上端の高さにする。
4. 空の `[[div]]`、`[[span class]]` が、意図どおりの空の要素・インライン要素になるか。
5. テーマ側の `p` や `div` の余白が、HUD やカードに入り込まないか（`.x-root p` は0にしてある）。
6. **全幅化**。実サイトのテーマが Sigma-9 そのままか、SCP-JP独自の上書きがあるか。`#content-wrap`、`#main-content`、`#side-bar` の上書きが効くか。サイドバーのドロワーの背景色（白固定）がテーマに合うか、タッチ操作のタブレット（幅768px以上でホバーがない）で開けるか。プレビューは sigma9.css から抜いた規則の近似でしか確かめていない。
7. iPhone：Safari 26未満の代替表示、`M x y h0` の点が描かれるか（Safariでの零長線分の描画）、スクロール中の重さ。
8. **メモリ**。点の層15枚と背景が、それぞれ画像として描かれる。画面の幅が390pxのスマホ（DPR 3）で重くならないか。重ければ、層の数を減らす（`tools/extract_data.js` の `SPLIT`）。
9. 章の切替位置。区画の高さを `100svh` で揃えているので、アドレスバーの出入りで最大1割ほどずれうる。各章の前後に余裕を持たせてあるが、実機では未確認。

## 地名

`tools/places.py` に階層つきで161件（階層1: 県庁所在地など18、階層2: 主要都市、3: 市町、4: 東京・横浜の駅名など）。階層ごとに出る倍率が違い（1: いつでも、2: z≥1.5、3: z≥2.6、4: z≥3.6）、各章のカメラ位置へ投影して、固定のラベルや先に選んだ地名と重なるものを落とす（`build_wikidot.py` の `_cull`）。縦持ちと横長の両方で判定し、縦持ちの視野に入るものは縦持ちの判定に従う。`tools/check_places.py` で座標が陸の近くにあることを確かめられる（概略値で、内陸の誤りまでは検出しない）。

## SCP-JP に載せるときの注意

- ステージはトップバー・サイドバー・フッター・ライセンス表記を隠さない（本文領域の中だけに置く）。サイトのガイドは作業時点の最新を公式で確認する。
- 地図データの出典（地球地図日本、Natural Earth）、本文の出典と、CC BY-SA 3.0 の扱いはページ末尾に書いてある。ページ自体のライセンス表記はサイトの様式に合わせる。
- 点の数と位置、一部の時刻は**模式値・仮案**。設定の確定値として引用しない。

## 作り直し方

`tokyo-incident-map/` で実行する。

```
# 1. 元データを取る（地球地図日本。約13MB）
curl -o /tmp/japan.geojson https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson
# 1b. 鉄道・道路（Natural Earth 10m。nvkelso/natural-earth-vector の geojson）
#     python3 -I wikidot/tools/extract_net.py ne_10m_railroads.geojson ne_10m_roads.geojson   （net.json を作る。net.json は同梱済み）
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
| `CSS-GUIDE.md` | CSSの解説書（仕組み、クラスの意味、直し方） |
| `preview.html` | 近似のWikidot枠でのプレビュー（ソースを変換して作る） |
| `tools/extract_data.js` | 元モデルを実行し、点・融解域・件数・地点を `data.json` に出す |
| `tools/data.json` | 上の出力（約125KB） |
| `tools/basemap.py` | `japan.geojson` から海岸線・都県界のSVGパスを作る（150%の範囲）。線のパスも作る |
| `tools/extract_net.py`、`tools/net.json` | Natural Earth から幹線鉄道・道路を取り出した結果（約23KB） |
| `tools/places.py`、`tools/check_places.py` | 地名の表と、陸にあるかの検査 |
| `tools/build_wikidot.py` | CSS（キーフレーム）と本文を組み、ソースを出す |
| `tools/make_preview.py` | ソースを近似のWikidot枠のHTMLに変換する |
| `tools/verify.py` | Playwrightで章ごとの状態とスクリーンショットを確かめる |

## 出典

- 海岸線・都県界：地球地図日本（国土地理院）。[dataofjapan/land](https://github.com/dataofjapan/land) 経由で取得し、簡略化した。
- 鉄道・道路：[Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン）。[nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) 経由で取得し、簡略化した。
- Sigma-9 の規則：[ish6/sigma9](https://github.com/ish6/sigma9) の `sigma9.css`。
- 設定・時系列：[scenario.md](../scenario.md) と同じ。
- Wikidot の制約の知見：「引き継ぎ：Wikidot・CSS・ページデザイン知見集」（Claude Doc）。

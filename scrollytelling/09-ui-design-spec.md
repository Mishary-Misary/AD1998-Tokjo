# スクローリーテリング記事 UI設計書

対象：東京事変（AD1998-Tokjo）のスクローリーテリング記事。Wikidot版と自前サイト版の両方に使います。
版：2026-12-29

この文書の値は、記事の**全ページ・全部品**に適用します。迷ったら次の順で優先します。

1. 読める・操作できる（アクセシビリティ）
2. 使いやすい
3. 画面全体で見せる
4. 演出

## 0. 前提にした判断

違っていれば直します。

- **常時ダーク**にします。外観の切り替えは設けません。Apple HIGはアプリ独自の切り替えを避けるよう勧め、没入して見るコンテンツでは常時ダークも認めています。印刷と強制カラーは例外です。
- **全画面は「映像を全面に敷く」こと**で実現します。スクロールの速さや向きは変えません。
- 余白の基準単位は**4px**の1種類です。
- Wikidotのサイト共通のヘッダーやサイドバーは、テーマ側の管理なので対象外です。

## 1. 設計原則

| # | 原則 | 主な根拠 |
| --- | --- | --- |
| 1 | 映像が主役。背景は画面の端まで伸ばし、操作部品は映像と区別する | Apple HIG Layout |
| 2 | 1画面に1つの主張、1つの変化 | 段階的開示（Apple）、短いテンポ（The Pudding） |
| 3 | 近さと整列で関係を示す | Apple、Fluent 2† |
| 4 | 寸法は基準単位の倍数だけで作る | Carbon、Atlassian、Ant Design |
| 5 | 色と寸法は値ではなく役割の名前で呼ぶ | Atlassian、Material 3 |
| 6 | 端末の種類ではなく、使える広さで組み替える。内容と機能は減らさない | Apple、Material 3 |
| 7 | 色だけで伝えない | Apple、WCAG 2.2 |
| 8 | 動きには目的を持たせ、止められるようにする。動きなしでも全部伝わる | Apple Motion、WCAG 2.3.3 |
| 9 | 操作には必ず状態を返す | Material 3、Fluent 2† |
| 10 | スクロールは読み手のもの。奪わない | Bostock、NN/g |
| 11 | 本文はいつも読める濃さにする。薄くしたり消したりしない | NN/g |

†は12/27の「統合UIデザイン仕様」から引き継いだ内容で、今回は原典を再確認していません。

## 2. 6システムの比較と採用値

数値の単位はpx（Appleはpt、Materialはdp）です。

### 2.1 余白

| システム | 刻み | 主な値 | 取り入れる点 |
| --- | --- | --- | --- |
| Apple HIG | 数値の段階は定めていない | 安全領域と標準の余白ガイド | 安全領域を必ず避ける |
| Material 3 | 8（細部は4）† | 8の倍数が中心† | 大きな区切りは8の倍数 |
| Fluent 2 | 2と4が混在 | 2, 4, 6, 8, 10, 12, 16, 20, 24, 32 | 近さでまとめる† |
| Carbon | 主に8、細部は2・4 | 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96, 160 | 段を飛ばして階層を作る |
| Atlassian | 8基準 | 0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80 | 値に名前を付ける |
| Ant Design | 4 | 4, 8, 12, 16, 20, 24, 32, 48 | 段を少なく保つ |
| **採用** | **4のみ** | **4, 8, 12, 16, 24, 32, 48, 64, 96** | |

4を選んだのは、6システムの主要な値の大半が4の倍数で表せるからです。2・6・10は使いません。

### 2.2 グリッド

| システム | 列 | 列間・外余白 | 取り入れる点 |
| --- | --- | --- | --- |
| Apple HIG | iOSでは列数を定めていない | 安全領域と余白ガイド | 横幅はcompact／regularで考える |
| Material 3 | 幅ごとにペインで構成† | 外余白16／24† | 外余白の値 |
| Fluent 2 | 12が一般的† | 基準単位の倍数† | 幅で再配置 |
| Carbon | 4／8／16 | 列間32（密な版は1）。外余白0〜24 | 4→8と倍に増やす |
| Atlassian | 2／6／12† | 列間12→16、外余白16→32† | 最大幅を決める |
| Ant Design | 24 | 列間は任意 | 占有列数で幅を指定 |
| **採用** | **4／8／12** | **列間16→24、外余白16→32** | |

### 2.3 文字

| システム | 本文 | 最小・小 | 取り入れる点 |
| --- | --- | --- | --- |
| Apple HIG | 17（iOS標準） | 11 | 文字拡大に追従する |
| Material 3 | 16/24（body-large） | 11/16（label-small） | 役割別の段階 |
| Fluent 2 | 14/20 | 10/14 | 行の高さを4や2の格子に置く |
| Carbon | 16（body-02） | 12† | 見出しと本文を別の段階にする |
| Atlassian | 14/20、大16/24 | 12/16 | rem指定 |
| Ant Design | 14 | 12† | 表や凡例は小さめ |
| **採用** | **16/28** | **12/20** | |

日本語の長文は行間が詰まると読みにくいため、行間は1.75にします。これは設計上の判断です。

### 2.4 レスポンシブ

| システム | 区切り | 取り入れる点 |
| --- | --- | --- |
| Apple HIG | compact／regular（幅と高さ） | 高さも判定に使う |
| Material 3 | 600, 840, 1200, 1600† | 採用する区切りの元 |
| Fluent 2 | 480, 640, 1024, 1366, 1920† | 折り返しと表示切替 |
| Carbon | 320, 672, 1056, 1312, 1584 | 320を最小幅にする |
| Atlassian | 320, 480, 768, 1024, 1440, 1768† | 広い画面は幅を制限 |
| Ant Design | 480, 576, 768, 992, 1200, 1600, 1920 | 1200の区切り |
| **採用** | **600, 840, 1200**（最小320） | |

### 2.5 ダーク・操作対象・動き

| システム | ダークの面 | 動きの時間 |
| --- | --- | --- |
| Apple HIG | base／elevatedの2段。手前ほど明るい | 短く正確に。数値の段階は定めていない |
| Material 3 | #141218、container #211F26 | 50〜1000ms |
| Fluent 2 | #292929、#1F1F1F | 50〜500ms |
| Carbon (g100) | #161616、#262626、#393939 | 70〜700ms |
| Atlassian | #1F1F21、#242528、#2B2C2F | 今回は未確認 |
| Ant Design | 黒を基準に段階的に明るく | 100〜300ms |
| **採用** | **#121417、#1D2025、#282C33** | **100〜300ms（地図移動のみ1000ms）** |

操作対象は、Apple HIGの標準44×44ptとMaterialの48dp†を両方満たす**48×48**にします。

### 2.6 食い違いと決め方

| 食い違い | 決定 |
| --- | --- |
| Apple「独自の外観切り替えは避ける」と「ダーク中心」 | 没入型の例外として常時ダーク |
| NN/g「特にモバイルでスクロール操作の改変は避ける」と全画面演出 | 標準スクロールのまま、背景だけを固定する |
| The Pudding「CSSのvhは使わない」とCSSだけの実装 | アドレスバーの伸縮で変わらない`svh`を使う |
| Bostock「クリックよりスクロール」とApple「段階的開示」 | 本筋はスクロール。目次・注・出典だけ操作で開く |
| 本文14（Ant・Atlassian・Fluent）と16〜17（Apple・Material） | 読み物なので16 |

## 3. 統一仕様

### 3.1 余白と寸法

| トークン | 値 | 使う所 |
| --- | --- | --- |
| `--s1` | 4 | 見出しと時刻の間 |
| `--s2` | 8 | タグの内側、操作対象どうしの間隔 |
| `--s3` | 12 | 一覧の行内 |
| `--s4` | 16 | compactのカード内側・列間・外余白 |
| `--s6` | 24 | medium以上のカード内側・列間・外余白 |
| `--s8` | 32 | largeの外余白、部品の間 |
| `--s12` | 48 | 小見出しの区切り、章の区切り（compact） |
| `--s16` | 64 | 章の区切り（medium以上） |
| `--s24` | 96 | 章の区切り（large） |

- padding、margin、gapは、この表の値か0だけを使います。
- 部品の寸法、行の高さ、角丸も4の倍数です。
- 例外は、線と輪郭の1px・2px、端末が返す安全領域の値、グリッドが計算する列幅です。
- `svh`は舞台・表紙・段落・図の高さにだけ使い、余白には使いません。

### 3.2 グリッドと重なり順

区分は**舞台の幅**で判定します（自前サイトでは画面幅、Wikidotでは置かれた列の幅）。

| 区分 | 舞台の幅 | 列 | 列間 | 外余白 | カードの位置 |
| --- | --- | --- | --- | --- | --- |
| compact | 320–599 | 4 | 16 | 16 | 全4列、下寄せ |
| medium | 600–839 | 8 | 24 | 24 | 2〜7列、下寄せ中央 |
| expanded | 840–1199 | 12 | 24 | 24 | 1〜6列、上下中央 |
| large | 1200以上 | 12 | 24 | 32 | 1〜5列、上下中央 |

- カードの最大幅は480です。長文ページの本文は最大640です。
- グリッドの最大幅は1440です。**映像だけはグリッドを無視して端まで**敷きます。
- 外余白は `max(外余白, 安全領域)` です。

重なり順は、映像0 → 下敷き1 → 段落カード2 → アプリバー3 → 目次・ダイアログ4。

### 3.3 レスポンシブと被写体の置き場所

```
compact / medium        expanded / large
┌──────────────┐        ┌────────────────────┐
│ バー 48      │        │ バー 48            │
│   被写体     │        │┌──────┐            │
│（中央やや上）│        ││カード│  被写体    │
│              │        │└──────┘            │
│┌───カード───┐│        │                    │
└──────────────┘        └────────────────────┘
    映像は全面                映像は全面
```

| 区分 | 映像の中心（カメラの狙い） |
| --- | --- |
| compact・medium | 横は中央。縦は画面の中央のやや上（画面高の46%）。カードはスクロールで通り過ぎるので、段落が止まる位置で重なってもよい |
| expanded | 7〜12列の中央 |
| large | 6〜12列の中央 |

**静的レイアウト**：次のどれか1つに当たれば、舞台を固定せず「完成形の図 → 本文」を順に並べます。

1. 画面の高さが480px（30rem）未満（横向きのスマホ、大きな文字拡大）
2. 「動きを減らす」の端末設定、または記事内の切り替え
3. スクロール連動（`animation-timeline`）に非対応のブラウザ、JavaScript版ではJavaScript無効
4. テキスト版

静的レイアウトを**CSSの既定**にし、条件がそろった時だけ全画面にします。図は章ごとに1枚、段落で大きく変わる場合は段落ごとに置きます。

### 3.4 文字

書体は `system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans JP", "Yu Gothic UI", Meiryo, sans-serif`。太さは400と600だけです。指定はremで行います。

| トークン | compact | medium・expanded | large | 太さ | 使う所 |
| --- | --- | --- | --- | --- | --- |
| display | 40/48 | 56/72 | 72/88 | 600 | 表紙の題 |
| numeral | 48/56 | 72/80 | 96/104 | 600 | 大きな数字（等幅数字） |
| headline | 28/36 | 32/44 | 40/52 | 600 | 章の題 |
| title | 20/28 | 20/28 | 24/32 | 600 | 段落の見出し |
| body | 16/28 | 16/28 | 16/28 | 400 | 本文 |
| label | 14/20 | 14/20 | 14/20 | 400・600 | 時刻、ボタン、地点名 |
| caption | 12/20 | 12/20 | 12/20 | 400 | 出典、凡例、周辺の地名 |

- 最小は12pxです。画像の中の文字も、表示上12px以上にします。
- 見出しは `text-wrap: balance`、本文は `line-break: strict`。両端揃えと斜体は使いません。
- 段落カードの本文は**80字まで**（上限）。超えるときは段落を分けます。
- 文字の拡大200%と、行間・字間の上書き（WCAG 1.4.12）で欠けないように、高さは固定せず `min-height` にします。

### 3.5 色（ダーク）

| 役割 | 値 | 背景`bg`との比 | 面`surface`との比 |
| --- | --- | --- | --- |
| `bg` 背景・地図の海 | #121417 | — | — |
| `surface` カード・バー・地図の陸 | #1D2025 | — | — |
| `surface-raised` 目次・ダイアログ・hover | #282C33 | — | — |
| `selected` 選択中・押下 | #1E2F47 | — | — |
| `text` 本文 | #ECEEF2 | 15.88 | 14.06 |
| `text-secondary` 補足 | #B4BAC4 | 9.46 | 8.37 |
| `primary` 主要・リンク・地点・フォーカス | #8AB8F5 | 9.01 | 7.98 |
| `primary-hover` | #A8CBF8 | 11.04 | 9.77 |
| `on-primary` 主要色の上の文字 | #0B1F38 | primaryの上で 8.09 | |
| `border` 飾りの区切り線 | #363B43 | 1.64 | 1.45 |
| `border-strong` 操作部品の輪郭、地図の海岸線 | #858D9A | 5.51 | 4.88 |
| `disabled` 無効 | #6B727D | 3.80 | 3.37 |
| `danger` 危険・崩壊域 | #FFB4AB | 10.87 | 9.62 |
| `warning` 注意・データ系列2 | #F2C46D | 11.33 | 10.03 |
| `success` 完了・データ系列3 | #8FD3A0 | 10.54 | 9.33 |
| `data-4` データ系列4 | #D7AEFB | 9.96 | 8.82 |

- 基準：本文は7:1以上、補足は4.5:1以上、部品の輪郭や地点は3:1以上。
- `border` は飾り専用です。操作部品の境界には `border-strong` を使います。
- データ系列は `primary`、`warning`、`success`、`data-4` の色を順に使い、最大4つ。必ず直接ラベルか形・線種を併用します。同じ図の中で、系列の色を状態の意味にも使いません。`danger` は崩壊域と失敗だけに使います。
- 純白の面を含む写真や資料画像は、明るさを85%に落とします。

**映像の上に文字や部品を置く規則**（背後が真っ白でも基準を満たす濃さ）

| 置くもの | 下敷き | 最悪時の比 |
| --- | --- | --- |
| 段落カード、バー、凡例、ボタン | `surface` 92% | 本文11.09、補足6.60、輪郭3.85 |
| 表紙の題、写真の説明 | `bg` 80%以上の幕（文字の範囲全体） | 本文8.55、補足5.09 |

80%の幕の上では輪郭線が2.97:1になるため、**操作部品は幕に直接置かず**、92%の面に載せます。「透明度を下げる」「コントラストを上げる」の設定と強制カラーでは、下敷きを100%にします。

### 3.6 形と深さ

- 角丸は4（ボタン、タグ、入力）と12（カード、ダイアログ）の2種類。全画面の映像は0。
- 影は使いません。深さは面の明るさで示します（bg → surface → raised）。
- カードとボタンの輪郭は `outline`（内側に1px）で描き、寸法に影響させません。

### 3.7 動き

| トークン | 時間 | 使う所 |
| --- | --- | --- |
| `fast` | 100ms | hover、押下 |
| `base` | 200ms | 層や注記の出し入れ |
| `slow` | 300ms | 目次やダイアログの開閉、章の場面転換 |
| `camera` | 1000ms以下 | 時間で進む地図移動（使う場合のみ） |

緩急は、標準 `cubic-bezier(0.2,0,0.38,0.9)`、出現 `cubic-bezier(0,0,0.38,0.9)`、退場 `cubic-bezier(0.2,0,1,0.9)`（Carbon productive）。

- 地図の移動は fly-to にします（2026-12-30の指定）。段落が切り替わったら、`camera` の時間で次の地点へ飛びます。遠い移動は途中で引きます。
- 段落では地点に寄ります。全景は、広がりそのものを見せる段落だけにします。
- 1段落で動かすのは1つです。
- 視差、強制スナップ、ホイール操作の乗っ取り、縦操作での横移動は禁止します。
- 自動で動き続ける演出、点滅ループは置きません。閃光は1秒に3回以下。
- 原則は `transform` と `opacity` を動かします。地図カメラだけは、拡大のぼけを避けるため位置と大きさの変更を認めます（負荷を実測すること）。

### 3.8 操作と状態

- 操作対象は48×48以上、隣との間隔は8以上（本文中のリンクは除く）。

| 状態 | 見た目 |
| --- | --- |
| 通常 | 文字`text`、必要なら輪郭`border-strong` |
| hover | 面を`surface-raised` |
| 押下 | 面を`selected` |
| フォーカス | `primary`の2px輪郭、2px離す |
| 選択中 | 面を`selected` ＋ 左端の線か太字（色以外の手がかり） |
| 無効 | `disabled`の色と`aria-disabled`。可能なら無効にせず隠す |
| 処理中 | 文字で「読み込み中」 |
| 失敗 | `danger` ＋ 記号 ＋ 文章 ＋ 再試行 |

- hoverでしか見えない情報は作りません。
- 矢印、Space、PageUp/Down、Home/End、戻るボタンは、ブラウザ標準のまま働くようにします。
- 章はアンカーで移動できるようにし、段落ごとに履歴を増やしません。

### 3.9 アクセシビリティ（WCAG 2.2 AA＋一部AAA）

- 読み上げ順＝物語の順。DOMの順を視覚の順と合わせます。
- 見出しは、表紙h1 → 章h2 → 段落h3。`lang="ja"`。
- 先頭に「本文へ移動」と「テキスト版」。
- 映像の意味は段落の本文に書きます。飾りの層は `aria-hidden`。
- 固定バーがフォーカスを隠さないように `scroll-padding-top: 64px`。
- 読み上げ通知は章が変わった時だけ（`aria-live="polite"`）。
- 320px幅で横スクロールなし。画面の向きは固定しません。

### 3.10 画面の見せ方

映像の色と構図は自由に作れます。UI部品は92%の下敷きに載るので、背後がどんな絵でも読めます。

**場面の型**（分類はプロジェクトの演出カタログを基にしています）

| 型 | 画面の使い方 | 向く内容 | 静的時 |
| --- | --- | --- | --- |
| 全景 | 地図や風景を端まで。注記は1〜2個 | 章の始まり、被害の広がり | 完成形の1枚 |
| 寄り | 全景から1地点へカメラを移す | 現場の出来事 | 寄った後の1枚 |
| 数字 | 暗くした映像の、3.3の位置にnumeralを1つ | 件数、時刻、規模 | 最終値 |
| 対比 | 同じ構図の前と後 | 災害の前後 | 2枚並べる |
| 開示 | 文書を3.3の位置に大きく置き、黒塗りを外す | 報告書、記録 | 開示済みの文書 |
| 静寂 | 映像を止め、暗い画面に1文 | 章扉、大きな出来事の後 | 同じ |

**構図の規則**

- 主役は1つ。主役だけを`primary`か`danger`で示し、周りは暗く細くします。理解に必要な線や点は3:1以上を保ちます。
- 同じ型は3回続けません。大きな場面の後には静寂を置きます。
- 映像の切り抜きは縦長（compact・medium）と横長（expanded・large）の2種類を用意し、主役を3.3の位置に置きます。
- 章の雰囲気は映像の色味で変えます。文字や部品のトークンは変えません。
- 映像の上に直接置く大きな数字や題には、80%以上の幕を敷きます。
- どの映像にも出典と「創作」の区分を付けます。実在の地図を使う創作なので、報道と取り違えられないようにします。

## 4. ページ仕様

| ページ | 構成 | 固有の規則 |
| --- | --- | --- |
| 表紙 | 全面の映像、題（display）、導入60字以内、「二次創作」の表示、開始ボタン、目次、動きの説明 | 高さは`min-height:100svh`。下端に次の内容を少し見せるか「下へ」を文字で示す |
| 本編 | 章扉 → 段落の列 | 1章は3〜6段落を目安。章が多いので部でまとめる |
| 終幕 | まとめ、出典一覧、凡例、創作の範囲、関連記事 | 舞台を使わず通常の記事。本文幅640 |
| テキスト版 | 全章を静的レイアウトで | 本編と同じ本文。図には代替の説明 |
| 読み込み失敗・非対応 | 静的な図と本文、失敗の説明 | 本文は必ず読める |

全ページで、同じトークン、同じアプリバー、同じ末尾（出典と二次創作の表示）を使います。

## 5. コンポーネント仕様

| 部品 | 寸法・見た目 | 振る舞い・アクセシビリティ |
| --- | --- | --- |
| アプリバー | 高さ48＋安全領域。`surface` 92%。目次、章名（label）、動きの切り替え（版の違いは6.1） | 常に表示。自動で隠さない |
| 進行バー | 区切り式、高さ4、間隔4。済みは`primary`、未は`border-strong`、現在は高さ8 | 色に加えて高さと「3/24章」の文字で示す。操作はしない |
| 目次 | compactは全画面、medium以上は幅400の側面パネル。項目は高さ48以上 | Escで閉じ、元のボタンへ戻る。現在地は`aria-current` |
| 動きの切り替え | 48×48以上、文字ラベル「動きを減らす」 | 端末設定を初期値にする。保存できなくても動く |
| 表紙 | 題はdisplay、幕80% | 自動再生しない |
| 章扉 | headline＋日時（label）。前後の余白は48（compact）、64、96（large） | 静かな場面として、映像を動かさない |
| 舞台 | 幅100%、高さ100svh、`position:sticky` | 中でスクロールさせない |
| 段落カード | 内側16／24、角丸12、最大480、本文80字以内 | 内部スクロールと文字のフェードは禁止 |
| 地図 | 全面。海`bg`、陸`surface`、海岸線`border-strong` 1px | ピンチや回転で本文のスクロールを奪わない |
| 地点 | 丸12＋`bg`の輪郭2。名前はlabel 600、状態はlabel 400 | 種類は形でも区別。重なる名前は位置を変えるか隠す（本文には残す） |
| 凡例 | caption。画面にある項目だけ。compactはカード内、他は映像の右下 | 色見本に必ず名前 |
| 大きな数字 | numeral＋単位＋説明（label） | 本文にも最終値を書く。動く数字は`aria-hidden`。静的時は最終値 |
| グラフ | 線2px、直接ラベル、軸はcaption、系列4つまで | compactの注記は番号にして図の下へ。テキスト版に表 |
| 前後比較 | 同じ構図を重ね、「前」「後」を常時表示 | スクロールで開く。静的時は2枚を並べる |
| コマ送り | 各コマに時刻 | 静的時は全コマを一覧で並べる |
| 黒塗り開示 | 黒の帯を文字の上に重ねる | 既定は開示済み。読み上げは開示後の文 |
| 写真・イラスト | `object-fit:cover`＋焦点位置。縦横比は変えない | 代替テキスト。飾りは空の`alt` |
| 映像（動画） | 字幕、再生・停止ボタン48 | 自動再生しない。再生は読み手の操作で始める |
| キャプション・出典 | caption、`text-secondary`。「出典／時点／区分」 | すべての図に付ける |
| 根拠タグ | 高さ24、内側左右8、角丸4、caption | 「原典」「仮案」「創作」を文字で示す |
| ボタン | 高さ48以上、左右24（compactは16）、角丸4、label 600 | 主ボタンは1画面に1つ |
| アイコンボタン | 48×48、アイコン24 | 必ず読み上げ名を付ける |
| リンク | `primary`＋下線 | 行き先が分かる文言にする |
| 表 | label、行の高さ48以上、区切り線`border` | compactは項目を縦に積む |
| 注・折りたたみ | 見出し行48以上 | 開閉状態を読み上げに伝える |
| 読み込み・失敗表示 | 図の場所に完成形の静止画か説明文、再読み込みボタン | 失敗しても本文は読める |
| 関連記事・末尾 | 1列（compact）／2列（medium以上） | 見出しの高さは固定しない |

**表にない部品**を足すときは、3章のトークンだけを使い、48の操作対象、状態8種、静的時の表示を決めてから使います。

## 6. 実装

### 6.1 版ごとの違い（値は同じ）

| 項目 | 自前サイト | Wikidot |
| --- | --- | --- |
| 段落の切り替え | IntersectionObserver等、またはCSS | CSSのみ |
| 目次 | ダイアログ | 折りたたみ＋アンカー |
| 動きの切り替え | 記事内ボタン＋端末設定 | 端末設定のみ。テキスト版へのリンクを置く |
| 区分の判定 | コンテナクエリ（舞台の幅） | 同じ |
| 章名と進行バー | スクロールに合わせて更新 | 章名は各章の見出しで示す。進行バーは章扉に静的に置く |
| 全画面 | 画面幅いっぱい | 本文の列いっぱい。列からのはみ出し指定は実機確認後 |

Wikidotではページ側が明るいので、記事の範囲全体を `.t-story` の暗い背景で包みます。

### 6.2 中核CSS

Chromiumで画面表示の寸法を確認したCSSです。印刷とコントラスト設定の指定は未確認で、動きの定義は含みません。

```css
/* 中核CSS。既定は「静的レイアウト」。全画面の舞台は、条件がそろった時だけ上書きする */
.t-story{
  --bg:#121417; --surface:#1D2025; --surface-raised:#282C33; --selected:#1E2F47;
  --text:#ECEEF2; --text-secondary:#B4BAC4;
  --primary:#8AB8F5; --primary-hover:#A8CBF8; --on-primary:#0B1F38;
  --border:#363B43; --border-strong:#858D9A; --disabled:#6B727D;
  --danger:#FFB4AB; --warning:#F2C46D; --success:#8FD3A0; --data-4:#D7AEFB;
  --s1:.25rem; --s2:.5rem; --s3:.75rem; --s4:1rem; --s6:1.5rem;
  --s8:2rem; --s12:3rem; --s16:4rem; --s24:6rem;
  container:story / inline-size; color-scheme:dark;
  background:var(--bg); color:var(--text); line-break:strict; overflow-wrap:anywhere;
  font:400 1rem/1.75rem system-ui,-apple-system,"Segoe UI","Hiragino Sans","Noto Sans JP","Yu Gothic UI",Meiryo,sans-serif;
}
.t-story *{box-sizing:border-box}
.t-story :where(h1,h2,h3,p,figure){margin:0}
.t-story a{color:var(--primary)}
.t-story :focus-visible{outline:2px solid var(--primary); outline-offset:2px}

.t-bar{position:sticky; top:0; z-index:3; display:flex; align-items:center; gap:var(--s2);
  height:calc(var(--s12) + env(safe-area-inset-top)); padding:env(safe-area-inset-top) var(--s2) 0; background:rgb(29 32 37/.92)}
.t-btn{min-width:var(--s12); min-height:var(--s12); padding:0 var(--s4); border:0; border-radius:var(--s1);
  outline:1px solid var(--border-strong); outline-offset:-1px; background:transparent; color:var(--text);
  font-family:inherit; font-size:.875rem; font-weight:600; line-height:1.25rem}
.t-btn:hover{background:var(--surface-raised)}
.t-btn:active{background:var(--selected)}
.t-story [id]{scroll-margin-top:var(--s16)}

.t-figure{display:block; width:100%; aspect-ratio:4/3; max-height:80svh; background:var(--surface)}
.t-step{--cols:4; --gutter:var(--s4); --margin:var(--s4);
  display:grid; grid-template-columns:repeat(var(--cols),minmax(0,1fr)); column-gap:var(--gutter);
  width:100%; max-width:90rem; margin-inline:auto;
  padding:var(--s6) max(var(--margin),env(safe-area-inset-right)) var(--s6) max(var(--margin),env(safe-area-inset-left))}
.t-card{grid-column:1/-1; padding:var(--s4); border-radius:var(--s3); background:rgb(29 32 37/.92);
  outline:1px solid var(--border); outline-offset:-1px}
.t-meta{font-size:.875rem; line-height:1.25rem; color:var(--text-secondary); font-variant-numeric:tabular-nums}
.t-title{margin-block:var(--s1) var(--s2); font-size:1.25rem; font-weight:600; line-height:1.75rem; text-wrap:balance}
.t-tag{display:inline-block; margin-left:var(--s2); padding:0 var(--s2); border-radius:var(--s1);
  outline:1px solid var(--border-strong); outline-offset:-1px; font-size:.75rem; line-height:1.5rem; white-space:nowrap}

@container story (min-width:37.5rem){  /* 600 */
  .t-step{--cols:8; --gutter:var(--s6); --margin:var(--s6)}
  .t-btn{padding-inline:var(--s6)}
  .t-card{grid-column:2/span 6; justify-self:center; width:100%; max-width:30rem; padding:var(--s6)}
}
@container story (min-width:52.5rem){  /* 840 */
  .t-step{--cols:12}
  .t-card{grid-column:1/span 6; justify-self:start}
}
@container story (min-width:75rem){    /* 1200 */
  .t-step{--margin:var(--s8)}
  .t-card{grid-column:1/span 5}
  .t-title{font-size:1.5rem; line-height:2rem}
}

/* 下敷きを不透明にする設定 */
@media (prefers-contrast:more),(prefers-reduced-transparency:reduce){
  .t-bar,.t-card{background:var(--surface)}
}
@media print{
  .t-story{--bg:#FFFFFF; --surface:#FFFFFF; --text:#1A1D21; --text-secondary:#4A515C; --primary:#0B5CAD; color-scheme:light}
  .t-bar{display:none}
  .t-card{background:var(--surface)}
}

/* 全画面の舞台：画面表示で、高さ480px以上、動きを減らす設定でなく、対応ブラウザの時だけ。
   JavaScript版はHTMLに is-static を付けておき、初期化できたら外す */
@media screen and (prefers-reduced-motion:no-preference) and (min-height:30rem){
@supports (animation-timeline:view()){
  .t-story:not(.is-static) .t-chapter{display:grid; grid-template-columns:minmax(0,1fr)}
  .t-story:not(.is-static) :is(.t-stage,.t-steps){grid-area:1/1; min-width:0}
  .t-story:not(.is-static) .t-stage{position:sticky; top:0; align-self:start; height:100svh; overflow:clip; z-index:0}
  .t-story:not(.is-static) .t-stage .t-figure{width:100%; height:100%; max-height:none; aspect-ratio:auto}
  .t-story:not(.is-static) .t-steps{position:relative; z-index:2}
  .t-story:not(.is-static) .t-step{min-height:100svh; align-content:end; padding-top:var(--s16)}
  @container story (min-width:52.5rem){ .t-story:not(.is-static) .t-step{align-content:center} }
}
}
```

display、numeral、headlineは、3.4の値を同じ区切りで足してください。JavaScript版は、`.t-story` に `is-static` を付けたHTMLを出し、初期化できたら外します。

## 7. 不整合の見直し結果

余白の倍数、色の比、寸法を機械的に照合し、中核CSSは320×568〜1920×1080（横向き、動きを減らす設定、文字2倍を含む）で表示して測りました。

**見つけて直したもの**

| # | 不整合 | 対処 |
| --- | --- | --- |
| 1 | 320×568で100字のカードが高さ44%の位置まで上がり、被写体の領域（48%まで）に重なる | 本文を80字までに。80字なら上端は49% |
| 2 | 80%の幕の上では、操作部品の輪郭が2.97:1で基準3:1に届かない | 操作部品は92%の面に載せる |
| 3 | 進行バーの「済み」と「未」は色の差が小さく（1.64:1）、色では区別しにくい | 現在位置の高さを変え、「3/24章」の文字を併記 |
| 4 | 輪郭を`border`で引くと1.45:1で見えにくい | `border`は飾り専用、操作部品は`border-strong` |
| 5 | カードの輪郭を`border`指定にすると内側の幅が2px減り、1行の字数と高さがずれる | 寸法に影響しない`outline`にする |
| 6 | 全画面を負の余白で作ると「余白にvh系を使わない」に反する | 舞台と段落を同じグリッド枠に重ねる |
| 7 | ボタンの文字指定が無効な書き方で、丸ごと無視されていた | 個別の指定に分けた |
| 8 | 「自動で動き続ける演出は置かない」と、部品表の映像の扱いが食い違う | 動画は自動再生しない |
| 9 | 状態色（warning、success）をデータ系列にも使うと意味が混ざる | 同じ図で系列色を状態の意味に使わない |
| 10 | 静的レイアウトの条件（非対応、切り替え、印刷）がCSSに反映されていなかった | `@supports`、`is-static`、印刷用の指定を追加 |

**既存の見本・前の仕様と違う点**（実装の更新が必要）

| 項目 | これまで | この設計書 |
| --- | --- | --- |
| 狭い画面 | 地図を上、本文を下 | 映像を全面に敷き、カードを重ねる |
| 左右に並べる幅 | 画面840px、Wikidotは720px | 舞台の幅840px |
| 地図の時間移動 | 1.4秒 | 1000ms以下 |
| タグの行の高さ | 22px（4の倍数でない） | 24px |
| Wikidot版の配色 | ライトだけ | ダークだけ |
| マウスでの操作対象 | 32以上 | 48に統一 |
| 外観の切り替え | ライト／ダーク | 常時ダーク |

**残っている判断点**

- **常時ダーク**：明るい背景のほうが読みやすい人には、切り替え手段がありません。必要なら、テキスト版だけに明るい配色を足すのが影響の少ない方法です。
- **全画面の重ね表示**：カードは通過する間、映像の一部を隠します。狭い画面では被写体を中央のやや上に置くことを優先し、止まる位置での重なりは許します。
- **Wikidotの全画面**：本文の列より広げられるかは未確認です。列幅のままでも仕様は成り立ちます。

## 8. 出典と確認の範囲

**公式パッケージ（値を直接読み取り）**：@material/web 2.5.0、@fluentui/tokens 1.0.0-alpha.25、@carbon/layout 11.65.0・grid 11.68.0・type 11.73.0・motion 11.59.0・themes 11.88.0、@atlaskit/tokens 20.17.0、antd 6.7.5

**公式ページ・資料**

- [Apple HIG Layout](https://developer.apple.com/design/human-interface-guidelines/layout.md)
- [Apple HIG Dark Mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode.md)
- [Apple HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion.md)
- [Apple HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography.md)（検索結果の抜粋で確認）
- [WCAG 2.3.3 の解説](https://w3c.github.io/wcag/understanding/animation-from-interactions.html)（検索結果の抜粋で確認）
- 12/27の[統合UIデザイン仕様](https://claude.ai/artifact/8x29vZKcdU9shLSRe2gBim)（†の値）

**報道ビジュアル向け**

- [The Pudding: Responsive scrollytelling best practices](https://pudding.cool/process/responsive-scrollytelling/)
- [NN/g: Scrolljacking 101](https://www.nngroup.com/articles/scrolljacking-101/)
- [Mike Bostock: How to Scroll](https://bost.ocks.org/mike/scroll)
- [Datawrapper: responsive annotations](https://www.datawrapper.de/blog/better-more-responsive-annotations-in-datawrapper-data-visualizations/)（検索結果の抜粋で確認）

**確認していないこと**

- 本物のWikidot、Safari、Firefox、実機、読み上げソフト、強制カラーモード
- 利用者テスト。80字、1章3〜6段落、行間1.75は設計上の判断です
- Material 3とFluent 2の公式サイトの指針（†）

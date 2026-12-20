# 参考資料集

スクロールテリングの調査・実装で当たった資料の一覧。要約は自分の言葉で書いた（引用は最小限）。

**確認度の見かた**
- ◎ ページの本文を取得して読んだ
- ○ 検索結果の抜粋（冒頭や該当部分）で確認した。全文は読んでいない
- △ 存在と題名だけ確認した

調査時点は2026年12月19〜20日。ブラウザ対応など、変わりやすい情報には日付を添えた。

## 読む順番のおすすめ

1. 全体像：A の Shorthand の入門 → Nightingale（批判も含む）
2. 貼り付け：B の The Pudding「position sticky」
3. 作り方（CSSで）：D の Chrome「Scrollytelling」ガイド → MDN → WebKit のガイド
4. 作り方（JavaScriptで）：C の Scrollama
5. 地図：F の MapLibre のスクロール例
6. 公開前：G のアクセシビリティ

---

## A. 概観・歴史・批評

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Snow Fall（Wikipedia）](https://wikipedia.com/wiki/Snow_Fall) | ニューヨーク・タイムズの長編マルチメディア記事。2012年12月20日公開。のちに、このスタイルの出発点として語られる。 | ○ |
| [An introduction to scrollytelling（Shorthand）](https://shorthand.com/the-craft/an-introduction-to-scrollytelling) | 入門。位置に反応して、動画やアニメ、画像の切り替えを起こせる点が、新しい表現の余地を開いたと説明。同社の事例集（[12 examples](https://shorthand.com/the-craft/scrollytelling-examples/index.html)）もある。 | ○ |
| [The past, present and future of scrollytelling（Nightingale）](https://nightingaledvs.com/the-past-present-and-future-of-scrollytelling/) | 歴史と批評。スクロールを奪う挙動、出来の悪さ、物語との不一致、読者の負担、他アプリ内での表示の難しさなどの問題点と、向く場面（間を置きたい時、比較や時間変化）を整理。 | ◎ |
| [Scrolling into the Newsroom（John Benjamins）](https://benjamins.com/catalog/idj.22005.oes) | 報道現場でのスクロールテリングを扱う学術論文の書誌。 | △ |
| [The Guardian（MIT Open Documentary Lab）](https://opendoclab.mit.edu/interactivejournalism/the_guardian.html) | Snow Fall が、スクロールで多様な要素を見ていくウェブの美学の先駆けとされた、という位置づけ。 | ○ |
| [Scrollytelling: introduction ほか（欧州連合のデータ可視化ガイド）](https://data.europa.eu/apps/data-visualisation-guide/tag/scrollytelling) | 型ごとの章立て（図の連続、アニメーション遷移、パン＆ズーム、動画のように進める、見せて再生、設計のバリエーション）。[01-know-how.md](01-know-how.md) の「型」の名前の参考にした。 | △（章の題名のみ） |
| [What is scrollytelling（The Plus Addons、事業者のブログ）](https://theplusaddons.com/blog/scrollytelling/) | 「スクロール起動の出現」「貼り付け」「進行度連動」の3つの仕組みで整理。商用プラグインの宣伝を含むので、分類の参考としてだけ使う。 | ○ |

## B. 貼り付け（position: sticky）

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Easier scrollytelling with position sticky（The Pudding）](https://pudding.cool/process/scrollytelling-sticky/) | 「図が留まって、文章が流れ、終わると外れる」という定番の型を、`position: sticky` で JavaScript なしにする方法。`top` でどこに貼り付くかを決める。貼り付くのは親の範囲の中だけ。主要ブラウザで使える。未対応なら通常の配置に戻るので、`@supports` で代替を書ける。親の `overflow` や高さの注意は、このページには書かれていない。 | ◎ |
| [How to implement scrollytelling with six different libraries（The Pudding）](https://pudding.cool/process/how-to-implement-scrollytelling) | 6つのライブラリで同じ作例を作り比べた記事。 | △ |
| [Positioning Elements & Scrollytelling in CSS（Maggie Appleton）](https://maggieappleton.com/css-position) | `position` の復習ノート。`sticky` は、貼り付く場所に着くまで `relative` のように振る舞い、その後 `fixed` のようになる。親の指定にも触れる。 | ○ |

## C. JavaScript ライブラリ

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Scrollama（npm）](https://npmjs.com/package/scrollama) | `IntersectionObserver` を使う、軽量なスクロールテリング用ライブラリ。MITライセンス。貼り付けは CSS の `sticky` を推奨（従来の container 系の関数は非推奨）。古いブラウザ向けの polyfill は同梱されない。作例（基本、進行度、貼り付き）あり。リサイズ後は `resize()` を呼ぶ。 | ○ |
| [An Introduction to Scrollama.js（The Pudding）](https://pudding.cool/process/introducing-scrollama/) | 作者による紹介。スクロールイベントを監視する代わりに、`IntersectionObserver` で要素の出入りを検知する。理由は、イベント監視が動きの重さにつながるため。 | ○ |
| [Scrollama のGitHub](https://github.com/russellsamora/scrollama) | ソースと作例。（検索結果では、複製やミラーの表示も出た。取得元の確認を。） | △ |
| [react-scrollama（npm）](https://app.unpkg.com/react-scrollama@2.4.1/files/README.md) | React 向けの薄い包み。 | ○ |
| [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger) | アニメーションの進行を、スクロール量に結びつける（`scrub`）、要素を留める（`pin`）、位置で起動する機能を持つ、高機能なライブラリ。複雑な連動を、JavaScriptで細かく制御したい時に。ライセンス条件は公式で確認すること。 | ○ |

## D. CSS：スクロール連動アニメーション（仕様・解説）

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Scroll-driven Animations（W3C）](https://www.w3.org/TR/scroll-animations-1/) | 仕様。アニメーションの進行を、時刻ではなくスクロール位置に結びつける。編集中の最新版は [CSSWG のドラフト](https://drafts.csswg.org/scroll-animations/)。 | ○ |
| [Scroll-driven animation timelines（MDN）](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations/Timelines) | 概念の整理。スクロール進行の時間軸と、要素の可視進行の時間軸（`view()`）の2種類。スクロールが止まればアニメも止まる。名前つき時間軸と、`scroll()` / `view()` の匿名時間軸。 | ○ |
| [animation-timeline（MDN）](https://developer.mozilla.org/docs/Web/CSS/animation-timeline) | プロパティの書式。 | ○ |
| [Scrollytelling（Chrome for Developers）](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/scrollytelling) | スクロールテリングを、JavaScriptなしの CSS で作る手引き。章ごとに名前つきの `view-timeline` を付け、遠い要素から使うなら `timeline-scope` で見えるようにする。`animation-range` で、入る区間・出る区間を決める。視差を減らす設定で動きを切る。`transform` と `opacity` だけを動かす。`animation` ショートハンドの**後ろ**に `animation-timeline` と `animation-range` を書く。`@supports` で `animation-timeline` と `animation-range` の両方を確かめる。polyfill は使わず、必要なら `IntersectionObserver` で代替し、内容は隠さない。 | ◎ |
| [Animate elements on scroll with Scroll-driven animations（Chrome、2023）](https://developer.chrome.com/articles/scroll-driven-animations) | Chrome 115 で入った機能の、初出時の解説。スクロール進行／可視進行の時間軸、メインスレッドで動く従来の方法との違い。 | ○ |
| [A guide to Scroll-driven Animations with just CSS（WebKit）](https://webkit.org/blog/17101/a-guide-to-scroll-driven-animations-with-just-css/) | Safari 側の解説。対象・keyframes・時間軸の3部品で説明する。 | ○ |
| [How NRK uses scroll-driven animations（Chrome）](https://developer.chrome.com/blog/nrk-casestudy) | ノルウェーの放送局のスクロールテリングの事例。視差を減らす設定の判定も例に含まれる。 | ○ |
| [CSS scroll-driven animations（MDN 入口）](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_Scroll-driven_Animations) | プロパティ、関数、ガイドの一覧。 | ○ |

「スクロール連動（scroll-driven、進行がスクロール量）」と「スクロール起動（scroll-triggered、起動だけがスクロールで、進行は時間）」は別の仕様。W3C の2023年版の注記が区別を述べている（[版](https://www.w3.org/TR/2023/WD-scroll-animations-1-20230606/)）。このリポジトリが使うのは前者。

## E. ブラウザ対応

変わりやすいので、必ず最新を確認すること。

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Scroll-driven animations（Can I use）](https://caniuse.com/wf-scroll-driven-animations) | 調査時の表示：Chrome／Edge は115以降、Safari（iOS含む）は26以降が対応。Firefox は、表示されていた範囲（155まで）では未対応。 | ○ |
| [Firefox 159 enables CSS scroll-driven animations（InfoQ）](https://infoq.com/news/2026/12/firefox-159-scroll-animations) | Firefox 159 で既定で有効になったとの報道。Chrome／Edge は2023年7月、Safari は2025年9月に対応。**実機のFirefoxでは未確認。** | ○ |
| [Intent to Ship: Scroll-driven Animations（Mozilla）](https://groups.google.com/a/mozilla.org/g/dev-platform/c/uLZPrpA5Ic0) | Firefox 159 で既定オンにする意向の表明（2026年9月）。 | ○ |
| [Scroll-triggered animations（Can I use）](https://caniuse.com/wf-scroll-triggered-animations) | 別仕様（スクロール起動）の対応表。調査時は Chrome／Edge の146以降のみ。Firefox、Safari は未対応。 | ○ |
| [New to the web platform in March（web.dev）](https://web.dev/blog/web-platform-03-2026) | Chrome 146 でスクロール起動アニメが入った、という月報。 | ○ |

## F. 地図とスクロール

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Fly to a location based on scroll position（MapLibre）](https://maplibre.org/maplibre-gl-js/docs/examples/fly-to-a-location-based-on-scroll-position/) | 章を画面中央に捉えたら、`flyTo` で地図を動かす最小例。地図は固定、文章がスクロール。 | ○ |
| [同（Mapbox）](https://docs.mapbox.com/mapbox-gl-js/example/scroll-fly-to/) | 上と同系統の元の例。Mapbox はアクセストークンが要る。 | ○ |
| [mapbox/storytelling](https://github.com/mapbox/storytelling) | 設定ファイルに章を書くだけで作れるテンプレート。 | ○ |
| [digidem/maplibre-storymap](https://www.github.com/digidem/maplibre-storymap) | 上のテンプレートを MapLibre 向けにしたもの。自前のタイルでも、オフラインでも使える。 | ○ |
| [Fly to a location on scroll（MapAtlas）](https://docs.mapatlas.xyz/sdk/examples/fly-to-location-on-scroll) | `IntersectionObserver` で章を捉える方法と、スクロール量から進行度を計算する方法の2通りを説明。 | ○ |

## G. アクセシビリティ

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [Understanding SC 2.3.3: Animation from Interactions（W3C）](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions) | 操作で起きる、本質的でない動きを、利用者が止められるようにする基準（AAA）。動きの設定を尊重すること。 | ○ |
| [C39: prefers-reduced-motion で動きを止める（W3C）](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html) | CSSでの達成方法。 | ○ |
| [SCR40: JavaScript で prefers-reduced-motion を調べる（W3C）](https://www.w3.org/WAI/WCAG22/Techniques/client-side-script/SCR40) | JavaScript側の方法（`matchMedia`）。 | ○ |
| [Using media queries for accessibility（MDN）](https://developer.mozilla.org/en-US/docs/Web/CSS/Media_Queries/Using_media_queries_for_accessibility) | `prefers-reduced-motion` の解説。値は `reduce` と `no-preference`。 | ○ |
| [scroll-animations と prefers-reduced-motion（CSSWG の議論）](https://lists.w3.org/Archives/Public/public-css-archive/2022Jun/0886.html) | スクロール連動のアニメを、設定で強制的に止める案は見送り。作る側が `prefers-reduced-motion` で自分で守る、という結論。 | ○ |

## H. Wikidot / SCP財団Wiki

| 資料 | 要点 | 確認度 |
| --- | --- | --- |
| [CSS Module（Wikidot）](https://www.wikidot.com/doc-modules:css-module) | `[[module CSS]]…[[/module]]` の書式。ページにCSSを差し込む。`show="true"` でCSSの文面を表示、`disable="true"` でCSSを無効にする引数がある。 | ○ |
| [ftml（Wikidot構文のパーサ）の Modules.md](https://docs.rs/crate/ftml/latest/source/docs/Modules.md) | モジュールの種類と、CSSモジュールの本文が「生」であることなどの記述。 | ○ |
| [scpwiki/sigma（Sigma-10 / 旧 Sigma-9）](https://github.com/scpwiki/sigma) | 英語版SCP Wikiの標準テーマ。CC BY-SA 3.0。Sigma-9 として作られ、現在 Sigma-10 として保守されている。 | ○ |
| [ish6/sigma9](https://github.com/ish6/sigma9) | Sigma-9 のコピー。東京事変のCSS版の動作確認用の枠は、この系統のCSSを模した。日本語版が実際に使うテーマとの一致は未確認。 | ○ |

SCP-JP の細かい決まり（レートモジュールや広告、上部バー、フッター、ライセンス表示を隠さない、など）は、[CSS-GUIDE.md](../tokyo-incident-map/wikidot/CSS-GUIDE.md) §1 に、この作品を作った時点の理解を書いた。投稿前に、**最新の公式ガイドを必ず確認**すること。

## I. このリポジトリの資料

| 文書 | 内容 |
| --- | --- |
| [CSS-GUIDE.md](../tokyo-incident-map/wikidot/CSS-GUIDE.md) | Wikidot版（CSSのみ）の実装解説。カメラ、点、融解域、HUD、全幅化 |
| [wikidot/README.md](../tokyo-incident-map/wikidot/README.md) | 実現可能性の検討と作り方 |
| [svg/README.md](../tokyo-incident-map/svg/README.md) | 地図だけの層分けSVG（背景に使う素材） |
| [tokyo-incident-map/README.md](../tokyo-incident-map/README.md) | HTML版（MapLibre）の構成 |

## 引用と著作権について

この資料集は、各資料の内容を要約して紹介するもので、本文の転載はしていない。リンク先の文章・画像・コードには、それぞれの著作権とライセンスがある。コードを流用する時は、各ライセンスを確かめること（Scrollama は MIT、Sigma-9 は CC BY-SA 3.0。GSAP は公式の条件を確認）。

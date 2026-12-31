"""exp-0077 型の記事テンプレートに、2枚のフレーム（固定の地図＋流れる本文）を組み込む。

使い方（このフォルダの親で）: python3 -I tokyo-incident-map-embed/make_page.py
出力は tokyo-incident-map/iframe-article.wikidot.txt。章の数を変えたら作り直す。
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://mishary-misary.github.io/AD1998-Tokjo/tokyo-incident-map-embed/"
story = (ROOT / "tokyo-incident-map/data/story.js").read_text(encoding="utf-8")
CHAPTERS = len(re.findall(r"^      time: ", story, re.M))
if not CHAPTERS:
    sys.exit("story.js の章を数えられません")
UNITS = CHAPTERS + 1  # 末尾の出典

CSS = """
/* 地図：画面に固定するフレームと、その上をページと一緒に流れる本文フレームを重ねる。
   スクロールするのはページだけ。親に overflow:hidden / auto を付けると固定が効かなくなる */
body{
    margin: 0;
}
#content-wrap, #content-wrap #main-content, #main-content #page-content{
    width: auto;
    max-width: none;
    margin: 0;
    padding: 0;
}
#page-content .article-content{
    width: 100%;
    max-width: none;
    margin: 0;
}
#page-content .tim-story{
    display: grid;
    grid-template-columns: minmax(0, 1fr);
}
#page-content .tim-stage, #page-content .tim-text{
    grid-area: 1 / 1;
    min-width: 0;
}
#page-content .tim-stage{
    position: sticky;
    top: 0;
    align-self: start;
    /* URL欄やタブ一覧が引っ込んだ後の高さに合わせる（出ている間は下端が画面の外に隠れる）。
       svh だと引っ込んだ時に下に余白ができ、dvh だと開閉のたびに地図が作り直しになる */
    height: 100vh;
    height: 100lvh;
}
#page-content .tim-text{
    position: relative;
    z-index: 2;
    width: 100%;
    height: calc(@UNITS@ * 125vh);
    height: calc(@UNITS@ * 125svh);
}
#page-content .tim-story p{
    height: 100%;
    margin: 0;
}
#page-content .tim-story iframe{
    display: block;
    width: 100%;
    max-width: none;
    height: 100%;
    border: 0;
    color-scheme: normal;
}
@media (min-width: 761px){
    #page-content .tim-text{
        width: 500px;
    }
}
"""

BODY = f"""[[div class="tim-story"]]
[[div class="tim-stage"]]
[[iframe {BASE}map.html frameborder="0" scrolling="no"]]
[[/div]]
[[div class="tim-text"]]
[[iframe {BASE}story.html frameborder="0" scrolling="no"]]
[[/div]]
[[/div]]"""

template = (ROOT / "scrollytelling/examples/article-template.txt").read_text(encoding="utf-8")
end = "[[/module]]"
if template.count("@@BODY@@") != 1 or end not in template:
    sys.exit("テンプレートに [[/module]] と @@BODY@@ が必要です")
cut = template.index(end)
out = template[:cut] + CSS.replace("@UNITS@", str(UNITS)).lstrip("\n") + template[cut:]
(ROOT / "tokyo-incident-map/iframe-article.wikidot.txt").write_text(out.replace("@@BODY@@", BODY), encoding="utf-8")
print("chapters", CHAPTERS)

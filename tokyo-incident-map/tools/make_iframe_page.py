"""exp-0077 型の記事テンプレートの本文欄に、地図の iframe を画面幅いっぱいで組み込んだ Wikidot ソースを作る。

iframe は GitHub Pages の iframe.html を直接読み込む（コードブロックは使わないので、どのページに貼ってもよい）。
使い方（このフォルダで）: python3 -I tools/make_iframe_page.py
出力は iframe-article.wikidot.txt。
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
URL = "https://mishary-misary.github.io/AD1998-Tokjo/tokyo-incident-map/iframe.html"
TOP = "50px"  # ヘッダー49px + 下線1px

CSS = """
/* 地図の iframe を画面幅いっぱいにする。本文欄とその親の、幅の上限と余白を外す */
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
#page-content .article-content p{
    margin: 0;
}
/* 高さは画面の高さから上端の分を引く。引かないと、開いた直後に下端のカードが画面の外になる */
#page-content .article-content iframe.tim-frame{
    display: block;
    width: 100%;
    max-width: none;
    height: calc(100vh - @TOP@);
    height: calc(100svh - @TOP@);
    min-height: 480px;
    border: 0;
}
"""

template = (HERE.parent / "scrollytelling/examples/article-template.txt").read_text(encoding="utf-8")
end = "[[/module]]"
if template.count("@@BODY@@") != 1 or end not in template:
    sys.exit("テンプレートに [[/module]] と @@BODY@@ が必要です")
cut = template.index(end)
out = template[:cut] + CSS.replace("@TOP@", TOP).lstrip("\n") + template[cut:]
body = f'[[iframe {URL} class="tim-frame" frameborder="0"]]'
(HERE / "iframe-article.wikidot.txt").write_text(out.replace("@@BODY@@", body), encoding="utf-8")

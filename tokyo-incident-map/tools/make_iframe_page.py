"""exp-0077 型の記事テンプレートの本文欄に、iframe.html を組み込んだ Wikidot ソースを作る。

使い方（このフォルダの親で）: python3 -I tools/make_iframe_page.py [ページ名] [サイト名]
  省略時は msr:exp-0077 と pseudo-scp-jp。出力は iframe-article.wikidot.txt。
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
page = sys.argv[1] if len(sys.argv) > 1 else "msr:exp-0077"
site = sys.argv[2] if len(sys.argv) > 2 else "pseudo-scp-jp"

template = (HERE.parent / "scrollytelling/examples/article-template.txt").read_text(encoding="utf-8")
html = (HERE / "iframe.html").read_text(encoding="utf-8").strip()

CSS = """
/* 地図の iframe。高さは画面の高さから上端（ヘッダーなど）の分を引く。
   引かないと、開いた直後に下端のカードが画面の外になる */
#page-content .article-content p{
    margin: 0;
}
#page-content .article-content iframe.tim-frame{
    display: block;
    width: 100%;
    height: calc(100vh - @TOP@);
    height: calc(100svh - @TOP@);
    min-height: 480px;
    border: 0;
}
"""
TOP = "58px"

body = f"""[!--
[[code type="html"]]
{html}
[[/code]]
--]

[[iframe https://{site}.wdfiles.com/local--code/{page}/1 class="tim-frame" frameborder="0"]]"""

end = "[[/module]]"
if template.count("@@BODY@@") != 1 or end not in template:
    sys.exit("テンプレートに [[/module]] と @@BODY@@ が必要です")
cut = template.index(end)
out = template[:cut] + CSS.replace("@TOP@", TOP).lstrip("\n") + template[cut:]
(HERE / "iframe-article.wikidot.txt").write_text(out.replace("@@BODY@@", body), encoding="utf-8")

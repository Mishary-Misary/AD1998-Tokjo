"""記事のテンプレートに、scrollytelling の見本を組み込む。

テンプレートの @@BODY@@ に見本の本文を入れ、見本の [[module CSS]] を先頭側の module の後ろに置く。
使い方: python3 -I tools/make_article.py article-template.txt wikidot-minimal.txt wikidot-article.txt
"""
import sys
from pathlib import Path

# 見本を記事に入れるときだけ足す指定。テンプレート側には書かない
INTEGRATION = """[[module CSS]]
/* 地点と進行バーの色をテーマの緑に合わせ、出典に左右の余白を付ける */
.article-content .mini-story{--primary:#006e54}
.article-content .mini-credit{padding:0 16px}
[[/module]]"""

template, demo, out = (Path(p) for p in sys.argv[1:4])
t = template.read_text(encoding="utf-8")
d = demo.read_text(encoding="utf-8")
end = "[[/module]]"
css = d[:d.index(end) + len(end)]
body = d[d.index(end) + len(end):].strip()
if t.count("@@BODY@@") != 1:
    sys.exit("テンプレートに @@BODY@@ が1つ必要です")
cut = t.index(end) + len(end)
page = t[:cut] + "\n" + css + "\n" + INTEGRATION + t[cut:]
out.write_text(page.replace("@@BODY@@", body), encoding="utf-8")

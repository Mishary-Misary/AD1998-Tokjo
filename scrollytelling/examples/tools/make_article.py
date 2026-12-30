"""記事のテンプレートに、scrollytelling の見本を組み込む。

テンプレートの @@BODY@@ に見本の本文を入れ、見本の [[module CSS]] を先頭側の module の後ろに置く。
使い方: python3 -I tools/make_article.py article-template.txt wikidot-minimal.txt wikidot-article.txt
"""
import sys
from pathlib import Path

template, demo, out = (Path(p) for p in sys.argv[1:4])
t = template.read_text(encoding="utf-8")
d = demo.read_text(encoding="utf-8")
end = "[[/module]]"
css = d[:d.index(end) + len(end)]
body = d[d.index(end) + len(end):].strip()
if t.count("@@BODY@@") != 1:
    sys.exit("テンプレートに @@BODY@@ が1つ必要です")
cut = t.index(end) + len(end)
page = t[:cut] + "\n" + css + t[cut:]
out.write_text(page.replace("@@BODY@@", body), encoding="utf-8")

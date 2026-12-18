"""貼り付け用ソース（tokyo-incident-map.wikidot.txt）を、近似のWikidot枠つきHTMLに変換する。

プレビュー専用。実際のWikidotの変換とは細部が違う（段落の扱い、テーマのCSSなど）。
ここで合っていても実サイトで崩れ得るので、試験ページで確認すること。
変換するのは、このソースが使う記法だけ: [[module CSS]]、[[div …]]、[[span …]]、**太字**、[URL 表示名]。
使い方: python3 -I wikidot/tools/make_preview.py
"""
import html
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / "tokyo-incident-map.wikidot.txt"
OUT = HERE.parent / "preview.html"

text = SRC.read_text(encoding="utf-8")
m = re.search(r"\[\[module CSS\]\]\n(.*?)\n\[\[/module\]\]\n", text, re.S)
css, body = m.group(1), text[m.end():]


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\[\[span class=\"([^\"]*)\"\]\]", r'<span class="\1">', s)
    s = s.replace("[[/span]]", "</span>")
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"\[(https?://\S+) ([^\]]+)\]", r'<a href="\1">\2</a>', s)
    return s


out, para = [], []


def flush():
    if para:
        out.append("<p>" + "<br>".join(inline(p) for p in para) + "</p>")
        para.clear()


for line in body.split("\n"):
    d = re.fullmatch(r"\[\[div class=\"([^\"]*)\"\]\]", line)
    if d:
        flush(); out.append(f'<div class="{d.group(1)}">')
    elif line == "[[/div]]":
        flush(); out.append("</div>")
    elif line.strip() == "":
        flush()
    else:
        para.append(line)
flush()

SHELL = """<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>プレビュー｜東京事変 災害拡散マップ（Wikidot版）</title>
<style>
/* ---- 近似のWikidotフレーム（プレビュー専用） ---- */
html,body{margin:0;background:#fff;color:#222;font:14px/1.6 sans-serif}
#header{background:#901;color:#fff;padding:14px 18px}#header h1{margin:0;font-size:20px}
#top-bar{background:#eee;border-bottom:1px solid #ccc;padding:6px 18px;font-size:12px}
#side-bar{display:none}
#main-content{padding:0 12px}
#page-title{font-size:26px;margin:.7em 0 .4em;border-bottom:1px solid #ccc}
#footer{background:#222;color:#aaa;padding:18px;font-size:12px;margin-top:2em}
@media (min-width:768px){
 #side-bar{display:block;position:fixed;left:0;top:90px;width:12em;font-size:12px;padding:8px 14px;color:#666}
 #main-content{margin-left:14em;max-width:46em;padding:0 16px}
}
/* ---- ここから下は [[module CSS]] の中身そのまま ---- */
__CSS__
</style></head><body>
<div id="header"><h1>SCP財団（近似フレーム／プレビュー専用）</h1></div>
<div id="top-bar">トップバー ｜ ログイン ｜ インターウィキ（隠さない）</div>
<div id="side-bar">サイドバー<br>ナビゲーション</div>
<div id="main-content"><div id="page-title">東京事変 災害拡散マップ（Wikidot版）</div>
<div id="page-content">
__BODY__
</div></div>
<div id="footer">フッター・ライセンス表記（隠さない）</div>
</body></html>
"""
OUT.write_text(SHELL.replace("__CSS__", css).replace("__BODY__", "\n".join(out)), encoding="utf-8")
print("wrote", OUT, OUT.stat().st_size, "bytes")

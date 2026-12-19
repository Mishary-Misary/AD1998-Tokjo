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
/* ---- Sigma-9 テーマ（ish6/sigma9 の sigma9.css）から、レイアウトに関わる規則だけを抜き出した近似（プレビュー専用） ---- */
html,body{margin:0;background:#fff;color:#222;font:14px/1.6 sans-serif}
#header,#top-bar{width:90%;max-width:980px;margin:0 auto}
#header{background:#901;color:#fff;padding:14px 18px;box-sizing:border-box}#header h1{margin:0;font-size:20px}
#top-bar{background:#eee;border-bottom:1px solid #ccc;padding:6px 18px;font-size:12px;box-sizing:border-box}
#content-wrap{position:relative;margin:2em auto 0;max-width:1040px;min-height:1300px}
#side-bar{position:absolute;top:.5em;left:2em;width:17em;padding:0;font-size:12px;color:#666;display:block}
#main-content{margin:0 2em 0 22em;padding:1em;position:relative}
#page-title{font-size:26px;margin:.7em 0 .4em;border-bottom:1px solid #ccc}
#page-content{min-height:720px}
#page-content div,#page-content div table{max-width:100%}
#footer{background:#222;color:#aaa;padding:18px;font-size:12px;margin-top:2em}
@media (min-width:768px) and (max-width:979px){#main-content{margin:0 4em 0 20em}}
@media (max-width:767px){
#main-content{max-width:90%;margin:0 5%;padding:0}
#side-bar{display:block;position:fixed;top:0;left:-25em;width:17em;height:100%;background:rgb(184,134,134);overflow-y:auto;z-index:10;padding:1em}
}
/* ---- ここから下は [[module CSS]] の中身そのまま ---- */
__CSS__
</style></head><body>
<div id="header"><h1>SCP財団（近似フレーム／プレビュー専用）</h1></div>
<div id="top-bar">トップバー ｜ ログイン ｜ インターウィキ（隠さない）</div>
<div id="content-wrap">
<div id="side-bar">サイドバー<br>ナビゲーション</div>
<div id="main-content"><div id="page-title">東京事変 災害拡散マップ（Wikidot版）</div>
<div id="page-content">
__BODY__
</div></div></div>
<div id="footer">フッター・ライセンス表記（隠さない）</div>
</body></html>
"""
OUT.write_text(SHELL.replace("__CSS__", css).replace("__BODY__", "\n".join(out)), encoding="utf-8")
print("wrote", OUT, OUT.stat().st_size, "bytes")

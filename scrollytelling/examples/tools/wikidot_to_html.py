"""wikidot-minimal.txt を、ブラウザで開ける簡易HTMLに変換する（動作確認用の粗いエミュレーション）。

Wikidot の実際の変換とは違う。対応するのは次だけ。
  [[module CSS]]…[[/module]] → <style>
  [[div class="…"]] / [[/div]] → <div class="…"> / </div>
  [[span class="…"]]…[[/span]] → <span class="…">…</span>
  [URL ラベル] → リンク、**太字** → <strong>、ほかの行 → <p>
テーマの代わりに #page-content と div{max-width:100%} だけを置く。
使い方: python3 -I tools/wikidot_to_html.py ../wikidot-minimal.txt out.html
"""
import html
import re
import sys
from pathlib import Path


def inline(line):
    s = html.escape(line, quote=False)
    s = re.sub(r'\[\[span class="([^"]*)"\]\]', r'<span class="\1">', s).replace("[[/span]]", "</span>")
    s = re.sub(r"\[(https?://\S+) ([^\]]+)\]", r'<a href="\1">\2</a>', s)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)


src = Path(sys.argv[1]).read_text(encoding="utf-8")
css = re.search(r"\[\[module CSS\]\](.*?)\[\[/module\]\]", src, re.S).group(1)
body = src[src.index("[[/module]]") + len("[[/module]]"):]

out = []
for line in body.strip().splitlines():
    line = line.strip()
    m = re.fullmatch(r'\[\[div class="([^"]*)"\]\]', line)
    if m:
        out.append(f'<div class="{m.group(1)}">')
    elif line == "[[/div]]":
        out.append("</div>")
    elif line:
        out.append(f"<p>{inline(line)}</p>")

page = f"""<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>東京事変 4章の見本（Wikidot版の確認用）</title>
<style>body{{margin:0;font-family:system-ui,-apple-system,"Segoe UI","Hiragino Sans","Noto Sans JP","Yu Gothic UI",Meiryo,sans-serif;background:#fff}}
p{{margin:0 0 1em}} #page-content{{max-width:960px;margin:0 auto}} #page-content div{{max-width:100%}}
a{{color:#0B5CAD}}</style>
<style>{css}</style></head>
<body>
<div id="page-content">
{chr(10).join(out)}
</div>
</body></html>
"""
Path(sys.argv[2]).write_text(page, encoding="utf-8")

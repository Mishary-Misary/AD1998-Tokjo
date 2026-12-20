"""wikidot-minimal.txt を、ブラウザで開ける簡易HTMLに変換する（動作確認用の粗いエミュレーション）。

Wikidot の実際の変換とは違う。対応するのは次だけ。
  [[module CSS]]…[[/module]] → <style>
  [[div class="…"]] / [[/div]] → <div class="…"> / </div>
  **太字** → <strong>、ほかの行 → <p>
使い方: python3 -I tools/wikidot_to_html.py ../wikidot-minimal.txt out.html
"""
import html
import re
import sys
from pathlib import Path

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
        out.append("<p>" + re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", html.escape(line)) + "</p>")

page = f"""<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>最小のスクロール連動（Wikidot版の確認用）</title>
<style>body{{margin:0;font-family:sans-serif}}p{{margin:0}}</style>
<style>{css}</style></head>
<body>
{chr(10).join(out)}
</body></html>
"""
Path(sys.argv[2]).write_text(page, encoding="utf-8")

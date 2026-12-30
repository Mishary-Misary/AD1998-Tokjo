"""Wikidot のソースを、Sigma-9 とテーマの CSS を当てた1枚の HTML にする（手元の確認用）。

本物の Wikidot の変換ではない。対応する書き方は次だけ。
  [[module CSS]]（中の @import も）、[[div]] [[div_]] [[span]]、[[collapsible]]、見出し ++、----、**太字**、
  [URL 名前]、[*URL 名前]、[# 名前]、アンカー [[# id]] と [#id 名前]。[[include]] は飛ばす。
段落は本物と同じように <p> で包む（[[div]] の中の1行も <p> になる前提で CSS を書くため）。

使い方:
  python3 -I wikidot_preview.py ページ.txt out.html \\
      --base sigma9.css --map https://scp-jp.github.io/files/=scp-jp-files/
--base は Wikidot の標準テーマ（github.com/SCP-CN-Tech/sigma9 の sigma9.css）。https の URL なら <link> で読む。
--map は @import の URL を手元のファイルに読み替える。読み替えない @import は <link> で読む。
"""
import argparse
import html
import re
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("src")
ap.add_argument("out")
ap.add_argument("--base")
ap.add_argument("--map", action="append", default=[])
args = ap.parse_args()

links = []


def expand(css):
    def sub(m):
        url = m.group(1)
        for rule in args.map:
            prefix, local = rule.split("=", 1)
            if url.startswith(prefix):
                return expand(Path(local, url[len(prefix):]).read_text(encoding="utf-8"))
        links.append(url)
        return ""
    return re.sub(r"""@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?\s*;""", sub, css)


src = Path(args.src).read_text(encoding="utf-8").replace("\r\n", "\n")
styles = []


def take_css(m):
    styles.append(expand(m.group(1)))
    return ""


src = re.sub(r"\[\[module\s+css\]\](.*?)\[\[/module\]\]", take_css, src, flags=re.S | re.I)
src = re.sub(r"\[\[include\b.*?\]\]", "", src, flags=re.S)


def inline(line):
    s = html.escape(line, quote=False)
    s = re.sub(r"\[\[span([^\]]*)\]\]", r"<span\1>", s).replace("[[/span]]", "</span>")
    s = re.sub(r"\[\*?(https?://\S+) ([^\]]+)\]", r'<a href="\1">\2</a>', s)
    s = re.sub(r"\[\[# ([\w-]+)\]\]", r'<a name="\1"></a>', s)
    s = re.sub(r"\[# ([^\]]*)\]", r'<a href="#">\1</a>', s)
    s = re.sub(r"\[(#[\w-]+) ([^\]]+)\]", r'<a href="\1">\2</a>', s)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)


out, para = [], []


def flush():
    if para:
        out.append("<p>" + "<br>".join(para) + "</p>")
        para.clear()


for line in src.split("\n"):
    parts = re.split(r"(\[\[/?div_?(?:\s[^\]]*)?\]\])", line.strip())
    if not line.strip():
        flush()
        continue
    for part in (p.strip() for p in parts):
        if not part:
            continue
        opening = re.fullmatch(r"\[\[div_?(\s[^\]]*)?\]\]", part)
        heading = re.match(r"(\+{1,6})\s+(.*)", part)
        fold = re.fullmatch(r'\[\[collapsible show="([^"]*)" hide="([^"]*)"\]\]', part)
        if fold:
            # 本物と同じ構造。開閉だけ、模擬表示用の小さなスクリプトで動かす
            flush()
            show, hide = (html.escape(t) for t in fold.groups())
            link = '<a class="collapsible-block-link" href="javascript:;" onclick="fold(this)">{}</a>'
            out.append(f'<div class="collapsible-block"><div class="collapsible-block-folded">{link.format(show)}</div>'
                       f'<div class="collapsible-block-unfolded" style="display:none"><div class="collapsible-block-unfolded-link">{link.format(hide)}</div>'
                       '<div class="collapsible-block-content">')
        elif part == "[[/collapsible]]":
            flush()
            out.append("</div></div></div>")
        elif opening:
            flush()
            out.append(f"<div{opening.group(1) or ''}>")
        elif part == "[[/div]]":
            flush()
            out.append("</div>")
        elif heading:
            flush()
            n = len(heading.group(1))
            out.append(f"<h{n}><span>{inline(heading.group(2))}</span></h{n}>")
        elif part == "----":
            flush()
            out.append("<hr>")
        else:
            para.append(inline(part))
flush()

# 順番は、標準テーマ → ページの @import → ページの module CSS
base = ""
if args.base and args.base.startswith("https://"):
    base = f'<link rel="stylesheet" href="{args.base}">'
elif args.base:
    base = f"<style>{Path(args.base).read_text(encoding='utf-8')}</style>"
link_tags = base + "".join(f'<link rel="stylesheet" href="{u}">' for u in links)
style_tags = "".join(f"<style>{s}</style>" for s in styles)
page = f"""<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Wikidot 模擬表示</title>
{link_tags}{style_tags}</head>
<body id="html-body"><div id="skrollr-body"><div id="container-wrap"><div id="container">
<div id="header"><h1><a href="#"><span>SCP財団</span></a></h1><h2><span>確保、収容、保護</span></h2></div>
<div id="content-wrap"><div id="main-content"><div id="page-title">模擬表示</div>
<div id="page-content">
{chr(10).join(out)}
<script>function fold(a){{const b=a.closest(".collapsible-block"),f=b.children[0],u=b.children[1],open=u.style.display==="none";
u.style.display=open?"block":"none";f.style.display=open?"none":"block"}}</script>
</div></div></div>
</div></div></div></body></html>
"""
Path(args.out).write_text(page, encoding="utf-8")

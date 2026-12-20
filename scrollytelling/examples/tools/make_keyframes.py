"""章の数と構図から、スクロール連動のカメラ keyframes と見出し切替の keyframes を出力する。

進行度（0〜1）と章の対応：章 i は進行度 i/(N-1) に止まる。
  止まる区間   ：章の前後 HALF 章ぶん（既定0.18）。この間は動かない。
  動く区間     ：隣の章の止まる区間の間。keyframe ごとに easing をつける。
  見出しの境界 ：章と章の中間（(i+0.5)/(N-1)）。

使い方:
  python3 -I make_keyframes.py "0,0,1;-12,6,2;14,-9,3;0,0,1"
  python3 -I make_keyframes.py "0,0,1;-12,6,2;14,-9,3;0,0,1" --half 0.18 --name mini
各章は「x,y,scale」（x,y は舞台の幅・高さに対する%、scale は倍率）。
"""
import argparse

EASE = "cubic-bezier(.55,0,.2,1)"


def pct(v):
    return f"{round(v * 100, 2):g}%"


def build(stops, half, name):
    n = len(stops)
    u = 1 / (n - 1)
    lines = [f"@keyframes {name}-cam{{"]
    knots = []
    for i, (x, y, s) in enumerate(stops):
        p = i * u
        for t in sorted({max(0.0, p - half * u), min(1.0, p + half * u)}):
            knots.append((t, x, y, s))
    for k, (t, x, y, s) in enumerate(knots):
        ease = f"; animation-timing-function:{EASE}" if k < len(knots) - 2 else ""
        lines.append(f"  {pct(t)} {{translate:{x:g}% {y:g}%; scale:{s:g}{ease}}}")
    lines.append("}")
    for i in range(n):
        on = max(0.0, (i - 0.5) * u)
        off = min(1.0, (i + 0.5) * u)
        parts = []
        if on > 0:
            parts.append(f"0%,{pct(on - 0.002)}{{opacity:0}}")
        parts.append(f"{pct(on)},{pct(off - 0.002) if off < 1 else '100%'}{{opacity:1}}")
        if off < 1:
            parts.append(f"{pct(off)},100%{{opacity:0}}")
        lines.append(f"@keyframes {name}-h{i}{{" + " ".join(parts) + "}")
    return "\n".join(lines)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("stops", help='例: "0,0,1;-12,6,2;14,-9,3;0,0,1"')
    ap.add_argument("--half", type=float, default=0.18)
    ap.add_argument("--name", default="mini")
    a = ap.parse_args()
    stops = [tuple(float(v) for v in s.split(",")) for s in a.stops.split(";")]
    print(build(stops, a.half, a.name))

"""章の数と構図から、スクロール連動のカメラと、章ごとの表示切替の keyframes を出力する。

進行度（0〜1）と章の対応：章 i は進行度 i/(N-1) に止まる。
  止まる区間   ：章の前後 HALF 章ぶん（既定0.18）。この間は動かない。
  動く区間     ：隣の章の止まる区間の間。keyframe ごとに easing をつける。
  表示の切替   ：章の前後0.24章ぶんは表示し、0.40章ぶんで消える（移動中は何も出さない）。

使い方:
  python3 -I make_keyframes.py "0,0,1;-12,6,2;14,-9,3;0,0,1"
  python3 -I make_keyframes.py "0,0,1;-12,6,2;14,-9,3;0,0,1" --half 0.18 --name mini
  python3 -I make_keyframes.py --box --name mini -- "-12,6,2;14,-9,3"   # 先頭がマイナスの時は -- の後に書く
各章は「x,y,scale」（x,y は舞台の幅・高さに対する%、scale は倍率）。
"""
import argparse

EASE = "cubic-bezier(.55,0,.2,1)"


def pct(v):
    return f"{round(v * 100, 2):g}%"


def camera(x, y, s, box):
    if not box:
        return f"translate:{x:g}% {y:g}%; scale:{s:g}"
    # 親（正方形）に対する実寸で書く。拡大のたびに描き直されるので、線と文字がぼけない
    left, top = round(50 - 50 * s + x, 2), round(50 - 50 * s + y, 2)
    size = round(100 * s, 2)
    return f"left:{left:g}%; top:{top:g}%; width:{size:g}%; height:{size:g}%"


def build(stops, half, name, box=False):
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
        lines.append(f"  {pct(t)} {{{camera(x, y, s, box)}{ease}}}")
    lines.append("}")
    # h{i}: 章iの地点や見出し。章の位置の前後だけ見せ、移動中は消す
    show, hide = max(0.24, half), max(0.24, half) + 0.16
    for i in range(n):
        p = i * u
        parts = []
        if i > 0:
            parts.append(f"0%,{pct(p - hide * u)}{{opacity:0}}")
        start = "0%" if i == 0 else pct(p - show * u)
        end = "100%" if i == n - 1 else pct(p + show * u)
        parts.append(f"{start},{end}{{opacity:1}}")
        if i < n - 1:
            parts.append(f"{pct(p + hide * u)},100%{{opacity:0}}")
        lines.append(f"@keyframes {name}-h{i}{{" + " ".join(parts) + "}")
    return "\n".join(lines)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("stops", help='例: "0,0,1;-12,6,2;14,-9,3;0,0,1"')
    ap.add_argument("--half", type=float, default=0.18)
    ap.add_argument("--name", default="mini")
    ap.add_argument("--box", action="store_true", help="translate/scale の代わりに left/top/width/height で出す")
    a = ap.parse_args()
    stops = [tuple(float(v) for v in s.split(",")) for s in a.stops.split(";")]
    print(build(stops, a.half, a.name, a.box))

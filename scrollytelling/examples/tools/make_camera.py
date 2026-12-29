"""章のリストから、カメラ移動のCSSを作る。章を足したり減らしたりしたら、リストを直して実行し直すだけ。

2つの方式を作れる（どちらも、章の数が変わったときの「割合の再計算」を、このツールが引き受ける）。
  --mode fly    章が切り替わったら時間で進む fly-to（05 の§6.1）。割合（%）は1つも要らない。
  --mode scrub  スクロール量に比例して動く（03・05 のレシピC）。keyframes の%を自動で出す。

章のリスト（1行1章。「x y 倍率」、# 以降は注釈）:
  0 0 1      # 章0 全体
  -12 6 2    # 章1
  14 -9 3    # 章2
x, y は舞台の幅・高さに対する%（translate の%）、倍率は scale。

使い方:
  python3 -I make_camera.py chapters.txt --mode fly
  python3 -I make_camera.py chapters.txt --mode scrub --name mini
  python3 -I make_camera.py --stops "0,0,1;-12,6,2;14,-9,3" --mode fly      # ファイルなしで直接
画像や文字を大きく拡大するときは --box を付ける。translate/scale は、拡大した絵がぼけることがある。
先頭の数字がマイナスのときは --stops="-12,6,2;..." の形で書く。

主な指定（fly）:
  --story .story  --cam .cam  --dip .dip   セレクタ（既定は左のとおり）
  --duration 1.4s  --dip-scale 0.35        移動にかかる時間、途中でどこまで引くか
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_keyframes import build as build_scrub, camera  # noqa: E402


def read_stops(args):
    if args.stops:
        return [tuple(float(v) for v in s.split(",")) for s in args.stops.split(";") if s.strip()]
    if not args.file:
        sys.exit("章のリスト（ファイル）か --stops を指定してください")
    stops = []
    for no, raw in enumerate(Path(args.file).read_text(encoding="utf-8").splitlines(), 1):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        nums = re.split(r"[\s,]+", line)
        if len(nums) != 3:
            sys.exit(f"{args.file}:{no} 行目は「x y 倍率」の3つが必要です: {raw!r}")
        try:
            stops.append(tuple(float(v) for v in nums))
        except ValueError:
            sys.exit(f"{args.file}:{no} 行目に数字でない値があります: {raw!r}")
    return stops


def build_fly(stops, a):
    n = len(stops)
    if n < 2:
        sys.exit("章は2つ以上必要です")
    name = a.name
    out = [
        "/* ↓ make_camera.py --mode fly で生成。章を増減したら、リストを直して作り直す */",
        '@property --idx{syntax:"<integer>";inherits:true;initial-value:0}',
        f"@keyframes {name}-idx{{from{{--idx:0}}to{{--idx:{n - 1}}}}}",
        f"{a.story}{{animation:{name}-idx auto linear both;animation-timeline:view();animation-range:contain 0% contain 100%}}",
        f"{a.cam}{{transition:" + ",".join(
            f"{p} {a.duration} ease-in-out" for p in (("left", "top", "width", "height") if a.box else ("translate", "scale"))
        ) + "}",
        f"{a.dip}{{animation-duration:{a.duration};animation-timing-function:ease-in-out}}",
        f"@keyframes {name}-dip-a{{50%{{scale:{a.dip_scale:g}}}}}",
        f"@keyframes {name}-dip-b{{50%{{scale:{a.dip_scale:g}}}}}",
    ]
    for i, (x, y, s) in enumerate(stops):
        ab = "a" if i % 2 else "b"
        out.append(
            f"@container style(--idx:{i}){{{a.cam}{{{camera(x, y, s, a.box)}}}"
            f"{a.dip}{{animation-name:{name}-dip-{ab}}}}}"
        )
    return "\n".join(out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="章のリストからカメラ移動のCSSを作る")
    ap.add_argument("file", nargs="?", help="章のリスト（1行1章: x y 倍率）")
    ap.add_argument("--stops", help='ファイルの代わりに直接: "0,0,1;-12,6,2"')
    ap.add_argument("--mode", choices=["fly", "scrub"], default="fly")
    ap.add_argument("--name", default="cam")
    ap.add_argument("--box", action="store_true", help="translate/scale の代わりに left/top/width/height で動かす（画像がぼけない）")
    ap.add_argument("--half", type=float, default=0.18, help="scrub: 章の前後で止まる長さ（章の間隔に対する割合）")
    ap.add_argument("--story", default=".story")
    ap.add_argument("--cam", default=".cam")
    ap.add_argument("--dip", default=".dip")
    ap.add_argument("--duration", default="1.4s")
    ap.add_argument("--dip-scale", type=float, default=0.35)
    a = ap.parse_args()
    stops = read_stops(a)
    if a.mode == "fly":
        print(build_fly(stops, a))
    else:
        if len(stops) < 2:
            sys.exit("章は2つ以上必要です")
        print(build_scrub(stops, a.half, a.name, a.box))

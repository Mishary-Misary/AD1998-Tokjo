#!/usr/bin/env python3
"""手法Bの往復検証：A の中間形式 → 偽タイル → b.py fetch → B の中間形式 が、元とほぼ同じ形になるか。

  python3 a.py all                       # 先に手法Aの中間形式を作っておく
  python3 tests/test_b_roundtrip.py      # 偽タイルを作り、b.py を通し、元と比べる。最後に build.py も通す

通れば、タイルの読み・復号・座標の戻し・帯でのまとめ・中間形式の書き出しは動いている。
通らなくても本物のタイルが悪いとは限らないが、本物は b.py probe で属性の値を確かめること。
"""
from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))

from shapely.geometry import box  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

from b import disk  # noqa: E402
from lib.dataset import Dataset  # noqa: E402


def run(*args):
    r = subprocess.run([sys.executable, *map(str, args)], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        print(r.stdout, r.stderr)
        sys.exit(f"失敗: {' '.join(map(str, args))}")
    return r.stdout


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "gsi"          # gsi（実タイルに似せた中身）か simple
    a_dir = ROOT / "data" / "a"
    if not a_dir.exists():
        sys.exit("先に python3 a.py all を実行してください。")
    tmp = Path(tempfile.mkdtemp(prefix="svgkit-b-test-"))
    fx = tmp / "fixture.pmtiles"
    print(f"模型の種類: {mode}")
    print(run("tests/make_fixture.py", a_dir, fx, mode).strip())
    run("b.py", "fetch", "--file", fx, "--bands", "12:0.3,10:0.7", "--data-root", tmp / "data")
    A, B = Dataset(a_dir), Dataset(tmp / "data" / "b")
    R = disk(0.5).intersection(box(139.3, 35.3, 140.3, 36.0))     # 偽タイルの範囲の内側で比べる
    bad = 0

    def report(name, a, b, tol):
        nonlocal bad
        ok = abs(b / a - 1) <= tol if a else b == 0
        bad += not ok
        print(f"  {'OK ' if ok else 'NG '} {name}: A={a:.5g} B={b:.5g} 比={b / a if a else float('nan'):.4f}")

    la = unary_union([g for g, _ in A.land]).intersection(R)
    lb = unary_union([g for g, _ in B.land]).intersection(R)
    report("陸の面積", la.area, lb.area, 0.005)
    print(f"      陸の食い違い（対称差/面積）= {la.symmetric_difference(lb).area / la.area:.5f}")
    for nm in ("pref_border", "muni_border"):
        la_ = unary_union([g for g, _ in getattr(A, nm)]).intersection(R).length
        lb_ = unary_union([g for g, _ in getattr(B, nm)]).intersection(R).length
        report(f"{nm} の長さ", la_, lb_, 0.03)
    for nm in ("rail", "road"):
        da, db = getattr(A, nm), getattr(B, nm)
        for cls in sorted(set(da) & {1, 2}):     # z12・z10 の帯の道路は等級2まで（b.py の BANDS）
            report(f"{nm} 等級{cls} の長さ",
                   unary_union(da[cls]).intersection(R).length, unary_union(db.get(cls, [])).intersection(R).length, 0.03)
    # 帯ごとの欠落が無いこと（実タイルで起きた「ドーナツ」の再発防止）
    rep = run("b.py", "report", "--data-root", tmp / "data")
    nz = [ln for ln in rep.splitlines() if ln.strip().startswith("z")]
    ok_cov = all(int(v) > 0 for ln in nz if "=" not in ln for v in ln.split()[1:3] + ln.split()[5:7]) if nz else False
    print("  OK " if ok_cov else "  NG ", "帯ごとの 陸・海岸線・鉄道・道路 がすべて取れている")
    bad += not ok_cov
    out = run("build.py", "--source", "b", "--data", tmp / "data" / "b", "--out", tmp / "out", "--window", "tokyo,master")
    print(out.strip().splitlines()[0])
    for p in ("tokyo", "master"):
        size = (tmp / "out" / p / "tokyo-incident-map.svg").stat().st_size
        print(f"  {p}: {size / 1024:.0f}KB")
    print("\n結果:", "すべて合格" if not bad else f"{bad}件が不合格", f"（作業フォルダ {tmp}）")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()

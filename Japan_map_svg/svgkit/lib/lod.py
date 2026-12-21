"""中心からの距離に応じて細かさを変える簡略化（ダグラス・ポイカー法の許容誤差を、頂点ごとに変える）。

許容誤差はWORLD座標の単位（1単位=約111m）で扱う。プロファイルは度（緯度）で指定する。
つなぎ目が出ないよう、区切って別々に簡略化せず、頂点ごとに許容誤差を決める。
線は両端と交点を残す（端点は必ず残る）。閉じた輪は、始点と最遠点の2点を固定してから簡略化する。
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .geo import K, lonlat_to_world


@dataclass(frozen=True)
class Uniform:
    t: float                      # 許容誤差（度）

    def tol(self, x, y):
        return np.full(len(x), self.t * K)

    def describe(self):
        return f"一律 {self.t}度（約{self.t * 111000:.0f}m）"


@dataclass(frozen=True)
class Graded:
    """center から r0（度）まで t0、r1（度）以遠で t1。間は対数で連続的に変える。"""
    t0: float
    t1: float
    r0: float
    r1: float
    center: tuple = (139.767, 35.681)      # 東京駅

    def tol(self, x, y):
        cx, cy = lonlat_to_world(*self.center)
        d = np.hypot(np.asarray(x) - cx, np.asarray(y) - cy) / K
        u = np.clip((d - self.r0) / (self.r1 - self.r0), 0.0, 1.0)
        return self.t0 * (self.t1 / self.t0) ** u * K

    def describe(self):
        return (f"段階的 中心から{self.r0}度まで{self.t0}度（約{self.t0 * 111000:.0f}m）、"
                f"{self.r1}度以遠で{self.t1}度（約{self.t1 * 111000:.0f}m）、間は対数で連続")


def _keep_mask(pts, tolv):
    n = len(pts)
    keep = np.zeros(n, dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        i, j = stack.pop()
        if j - i < 2:
            continue
        a, b = pts[i], pts[j]
        seg = pts[i + 1:j]
        ab = b - a
        l2 = float(ab @ ab)
        if l2 == 0.0:
            d = np.hypot(seg[:, 0] - a[0], seg[:, 1] - a[1])
        else:
            t = np.clip(((seg - a) @ ab) / l2, 0.0, 1.0)
            proj = a + t[:, None] * ab
            d = np.hypot(seg[:, 0] - proj[:, 0], seg[:, 1] - proj[:, 1])
        ex = d - tolv[i + 1:j]
        k = int(np.argmax(ex))
        if ex[k] > 0:
            m = i + 1 + k
            keep[m] = True
            stack.append((i, m))
            stack.append((m, j))
    return keep


def simplify_line(pts, profile):
    """pts: (n,2) のWORLD座標。簡略化した (m,2) を返す。"""
    pts = np.asarray(pts, dtype=float)
    if len(pts) <= 2:
        return pts
    return pts[_keep_mask(pts, profile.tol(pts[:, 0], pts[:, 1]))]


def simplify_ring(pts, profile):
    """閉じた輪（先頭と末尾が同じ点）。4点未満になったら None。"""
    pts = np.asarray(pts, dtype=float)
    if len(pts) < 5:
        return pts if len(pts) >= 4 else None
    body = pts[:-1]
    far = int(np.argmax(np.hypot(body[:, 0] - body[0, 0], body[:, 1] - body[0, 1])))
    if far == 0:
        return None
    tolv = profile.tol(pts[:, 0], pts[:, 1])
    first = pts[:far + 1]
    second = np.vstack([pts[far:-1], pts[0:1]])
    keep1 = _keep_mask(first, tolv[:far + 1])
    keep2 = _keep_mask(second, np.concatenate([tolv[far:-1], tolv[0:1]]))
    out = np.vstack([first[keep1], second[keep2][1:]])
    return out if len(out) >= 4 else None


def ring_area(pts):
    x, y = pts[:, 0], pts[:, 1]
    return 0.5 * abs(float(np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1])))

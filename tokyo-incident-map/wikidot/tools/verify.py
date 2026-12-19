"""プレビューを Playwright (Chromium) で開き、章ごとにスクロールして状態とスクリーンショットを確かめる。

使い方: python3 -I wikidot/tools/verify.py <出力フォルダ> [章の番号 ...]
確認項目: ページエラー、スクロール連動の有無、横スクロール、各章での HUD・カメラ・点の層の不透明度。
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

PREVIEW = (Path(__file__).resolve().parent.parent / "preview.html").as_uri()
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
chapters = [int(a) for a in sys.argv[2:]] or [0, 3, 5, 8, 10, 13, 16, 18, 20, 22, 24]

PROBE = """(i) => {
  const story = document.querySelector('.x-story');
  const H = innerHeight;
  const top = story.getBoundingClientRect().top + scrollY;
  scrollTo(0, top + i * H);
  return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => {
    const op = s => { const e = document.querySelector(s); return e ? +getComputedStyle(e).opacity : null };
    const map = document.querySelector('.x-map');
    const hud = [...document.querySelectorAll('.x-h')].map((e, k) => [k, +getComputedStyle(e).opacity]).filter(a => a[1] > 0.5).map(a => a[0]);
    r({
      i, scrollY: Math.round(scrollY), z: getComputedStyle(map).getPropertyValue('--z').trim(),
      translate: getComputedStyle(map).translate,
      hud, layers: Object.fromEntries(['d0a','d1','d3','d5','d6','d8','d9','x3','x4'].map(k => [k, op('.x-k-' + k)])),
      melt: getComputedStyle(document.querySelector('.x-melt')).clipPath.slice(0, 40),
      overflowX: document.documentElement.scrollWidth > innerWidth,
    });
  })));
}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp, dpr in (("m", {"width": 390, "height": 780}, 2), ("pc", {"width": 1440, "height": 900}, 1), ("t", {"width": 1024, "height": 768}, 1)):
        ctx = b.new_context(viewport=vp, device_scale_factor=dpr)
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(PREVIEW); page.mouse.move(vp['width'] - 5, 5); page.wait_for_timeout(600)
        info = page.evaluate("""() => ({
          supports: CSS.supports('animation-timeline: view()'),
          anims: document.getAnimations().length,
          timeline: document.getAnimations()[0] && document.getAnimations()[0].timeline && document.getAnimations()[0].timeline.constructor.name,
          storyH: document.querySelector('.x-story').offsetHeight, vh: innerHeight,
          stageH: document.querySelector('.x-stage').offsetHeight,
          stageW: document.querySelector('.x-stage').offsetWidth, vw: innerWidth,
          mapPx: Math.round(document.querySelector('.x-map').offsetWidth) })""")
        print(name, json.dumps(info, ensure_ascii=False))
        for i in chapters:
            r = page.evaluate(PROBE, i); page.wait_for_timeout(250)
            page.screenshot(path=str(out / f"{name}_{i:02d}.png"))
            print(name, json.dumps(r, ensure_ascii=False))
        print(name, "errors:", errs)
        ctx.close()
    b.close()

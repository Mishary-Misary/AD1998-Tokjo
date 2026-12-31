// 本文フレーム：親ページのどこが画面に映っているかを調べ、地図フレームに伝える。
// このフレームはスクロールしない（親が全体の高さを与える）。別オリジンでも IntersectionObserver は
// 「画面に映っている範囲」を返すので、細かく区切った目印を監視して画面の端の位置を得る。
(function () {
  "use strict";
  const sections = [...document.querySelectorAll("#story .step")];
  const units = sections.length + 1; // 章と、末尾の出典
  const SCREENS_PER_UNIT = 1.25; // 親ページの CSS（1区画 = 125svh）と合わせる
  const PARTS = 4; // 目印を画面より小さくして、どの位置でも端がどれかの目印に掛かるようにする
  document.documentElement.style.setProperty("--units", units);

  const root = document.documentElement;
  root.classList.toggle("phone", innerWidth < 500); // 地図フレームの返事が届くまでの仮の判定
  let value = 0;
  let measured; // 画面の高さの実測。URL欄の開閉で変わる
  const send = () => {
    for (let i = 0; i < parent.length; i++) parent[i].postMessage({ type: "tim-progress", value }, location.origin);
  };
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === "tim-hello") send();
    if (e.data.type === "tim-layout") root.classList.toggle("phone", e.data.phone);
  });

  const observer = new IntersectionObserver((entries) => {
    const unit = document.documentElement.clientHeight / units;
    let top, bottom;
    for (const { isIntersecting, intersectionRect: seen, boundingClientRect: box } of entries) {
      if (!isIntersecting) continue;
      if (seen.top > box.top + 0.5) top = seen.top;
      if (seen.bottom < box.bottom - 0.5) bottom = seen.bottom;
    }
    if (top !== undefined && bottom !== undefined) measured = bottom - top;
    const screen = measured || unit / SCREENS_PER_UNIT;
    // 画面の上端が本文より上にある（ヘッダーが見えている）間は、下端から求める
    const center = top !== undefined ? top + screen / 2 : bottom !== undefined ? bottom - screen / 2 : undefined;
    if (center === undefined) return;
    value = Math.min(Math.max(center / unit - 0.5, 0), sections.length - 1);
    sections.forEach((s, i) => s.classList.toggle("active", i === Math.round(value)));
    send();
  }, { threshold: Array.from({ length: 201 }, (_, i) => i / 200) });

  for (let i = 0; i < units * PARTS; i++) {
    const mark = document.createElement("div");
    mark.className = "mark";
    mark.style.top = `calc(${i} * 100vh / ${units * PARTS})`;
    mark.style.height = `calc(100vh / ${units * PARTS})`;
    document.body.appendChild(mark);
    observer.observe(mark);
  }
})();

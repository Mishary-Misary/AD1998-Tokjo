// 地図フレーム：本文フレームから届く章番号（小数）を受け取る
(function () {
  "use strict";
  window.externalProgress = 0;
  // 本文フレームは自分の幅から画面の幅が分からないので、地図側の判定を返す
  const narrow = window.matchMedia("(max-width: 760px)");
  const layout = (target) => target.postMessage({ type: "tim-layout", phone: narrow.matches }, location.origin);
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "tim-progress") return;
    window.externalProgress = e.data.value;
    layout(e.source);
  });
  // 本文フレームが先に読み込まれていた場合に備えて、現在位置を送ってもらう
  const hello = () => {
    for (let i = 0; i < parent.length; i++) parent[i].postMessage({ type: "tim-hello" }, location.origin);
  };
  if (parent !== window) { hello(); window.addEventListener("load", hello); }
})();

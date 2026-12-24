/*
 * 表示範囲モックアップ。dark-map（app.js が作る map）の上で、
 * 「記事の地図に出る範囲」を、複数の端末をまとめて考える。
 *
 *   最低表示範囲 … どの端末でも必ず映る範囲（要素は必ずここに入れる）
 *   最大表示範囲 … どれかの端末で映りうる範囲（地図データはここまで用意する）
 *
 * 最低範囲の決め方は2通り。
 *   overlap : 画面の中心と今の拡大率で、各端末の画面を重ねる。重複部分が最低範囲（既定）
 *   frame   : 青い枠を最低範囲にして、端末ごとに拡大率を変える
 * 計算は frame-calc.js（mode は overlap=fixed、frame=fit に対応）。
 */
(() => {
  const map = window.darkMap;
  const C = window.FrameCalc;
  const $ = (id) => document.getElementById(id);
  const KEY = "tokjo-frame-scenes-v4";
  const OLD_KEYS = ["tokjo-frame-scenes-v3", "tokjo-frame-scenes-v2", "tokjo-frame-scenes-v1"];

  const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2), f4 = (n) => n.toFixed(4);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COLOR = { min: "#5be28f", max: "#ffa94a", crop: "#c58bff", scene: "#6fa8ff", dev: "#8d9aa8" };
  const SHOW = 0.9;   // 枠が画面の表示域いっぱいにならないよう、余裕を持たせる

  // ---------- 端末 ----------
  const DEV = C.DEVICES.map((d) => ({ key: d.key, name: d.name, w: d.w, h: d.h }));
  const CUSTOM = { key: "custom", name: "任意", w: 1280, h: 720 };

  // ---------- 状態 ----------
  // frame は、mode が frame のときの青い枠の大きさ(px)
  const S = { frame: [1366, 768], mode: "overlap", devs: new Set(["phone-p", "tab-l", "laptop", "fhd"]), custom: [CUSTOM.w, CUSTOM.h], lock: false };
  const cfg = { acceptPx: C.DEFAULTS.acceptPx, cropTolPx: C.DEFAULTS.cropTolPx, marginPct: C.DEFAULTS.marginPct };
  let scenes = [];
  let locked = null;   // 固定中は、固定した時点の入力（中心・縮尺 または 範囲）

  const dimsOf = (key) => {
    if (key === "custom") return { name: "任意", w: S.custom[0], h: S.custom[1] };
    const d = DEV.find((x) => x.key === key);
    return { name: d.name, w: d.w, h: d.h };
  };
  const labelOf = (d) => `${d.name} ${d.w}×${d.h}`;
  const devsNow = () => [...S.devs].map(dimsOf);

  // ---------- 場面のデータ ----------
  //   overlap: { name, mode, center:[lng,lat], mpp, devs }
  //   frame  : { name, mode, bbox, frame:{w,h}, devs }
  const seeds = () => {
    const frame = { w: 720, h: 480 };
    const dev = [{ name: "PC 記事内", w: 720, h: 480 }];
    const mk = (name, c, z) => ({ name, mode: "frame", frame, devs: dev, bbox: C.bboxFromCenterZoom(c, z, frame.w, frame.h) });
    return [
      mk("例：日本全体", [137.5, 37.6], 4.9),
      mk("例：関東", [139.7, 35.9], 7.6),
      mk("例：23区", [139.75, 35.66], 10.3),
      mk("例：都心", [139.75, 35.69], 11.8),
    ];
  };
  const OLD_SIZES = { pc: ["PC 記事内", 720, 480], wide: ["横長", 960, 540], phone: ["スマホ 記事内", 360, 480], square: ["正方形", 600, 600] };
  const normalize = (s) => {
    const name = String(s.name || "場面");
    if (s.mode === "overlap" && s.center && s.mpp) return { name, mode: "overlap", center: s.center.map(Number), mpp: +s.mpp, devs: s.devs || [] };
    const bbox = s.bbox.map(Number);
    let frame, devs = s.devs, mode = s.mode;
    if (s.frame && s.devs) frame = s.frame;
    else if (s.ref && s.devs) frame = { w: s.ref.w, h: s.ref.h };                // 旧形式（基準端末）
    else { const o = OLD_SIZES[s.art] || OLD_SIZES.pc; frame = { w: o[1], h: o[2] }; devs = [{ name: o[0], w: o[1], h: o[2] }]; mode = "fit"; }   // さらに旧い形式
    if (mode === "fixed") {                                                      // 旧「同じ縮尺」は overlap に変換
      const c = C.center(bbox);
      return { name, mode: "overlap", center: c, mpp: C.spanM(bbox)[0] / frame.w, devs };
    }
    return { name, mode: "frame", frame, devs, bbox };
  };
  // 場面 → 計算に渡す形
  const calcInput = (s) => {
    if (s.mode === "overlap") {
      const f = { w: 1000, h: 1000 };   // 縮尺だけが意味を持つ（mpp0 = 幅 / 1000）ので、大きさは仮
      return { bbox0: C.bboxAround(s.center, s.mpp, f.w, f.h), frame: f, cm: "fixed" };
    }
    return { bbox0: s.bbox, frame: s.frame, cm: "fit" };
  };
  const analysisOf = (s) => { const i = calcInput(s); return C.analyzeMulti(i.bbox0, i.frame, s.devs, i.cm, cfg); };

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ S: { frame: S.frame, mode: S.mode, devs: [...S.devs], custom: S.custom, lock: S.lock }, cfg, scenes }));
    } catch (e) { /* 保存できなくても動く */ }
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      if (d && Array.isArray(d.scenes)) {
        scenes = d.scenes.map(normalize);
        if (d.S) { S.frame = d.S.frame || S.frame; S.mode = d.S.mode === "frame" ? "frame" : "overlap"; S.devs = new Set(d.S.devs); S.custom = d.S.custom || S.custom; S.lock = !!d.S.lock; }
        Object.assign(cfg, d.cfg || {});
        return;
      }
      for (const k of OLD_KEYS) {   // 古い形式の保存があれば引き継ぐ（場面だけ）
        const old = JSON.parse(localStorage.getItem(k) || "null");
        if (old && Array.isArray(old.scenes)) { scenes = old.scenes.map(normalize); Object.assign(cfg, old.cfg || {}); return; }
      }
    } catch (e) { /* 無視 */ }
    scenes = seeds();
  }

  // ---------- 入力欄 ----------
  function buildControls() {
    $("f-size").innerHTML = '<option value="free">自由（枠をドラッグ／数値で指定）</option>'
      + DEV.map((d) => `<option value="${d.key}">${esc(d.name)} ${d.w}×${d.h}</option>`).join("");
    $("devs").innerHTML = DEV.map((d) => `<label data-k="${d.key}"><input type="checkbox" value="${d.key}"> ${esc(d.name)}<span class="dim"> ${d.w}×${d.h}</span></label>`).join("")
      + '<label class="cu" data-k="custom"><input type="checkbox" value="custom"> 任意 <input type="number" id="d-w" min="200" max="5000" step="10"> × <input type="number" id="d-h" min="200" max="5000" step="10"></label>';
    syncControls();
  }
  function syncControls() {
    const hit = DEV.find((d) => d.w === S.frame[0] && d.h === S.frame[1]);
    $("f-size").value = hit ? hit.key : "free";
    $("c-w").value = S.frame[0]; $("c-h").value = S.frame[1];
    $("f-lock").checked = S.lock;
    $("d-w").value = S.custom[0]; $("d-h").value = S.custom[1];
    document.querySelectorAll("#devs input[type=checkbox]").forEach((b) => { b.checked = S.devs.has(b.value); });
    document.querySelectorAll('input[name="mode"]').forEach((r) => { r.checked = r.value === S.mode; });
    $("ctl-overlap").hidden = S.mode !== "overlap";
    $("ctl-frame").hidden = S.mode !== "frame";
    [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => { $(id).value = cfg[key]; });
  }

  // ---------- 画面の表示域・枠・十字 ----------
  const frameEl = $("frame"), crossEl = $("cross");
  // パネルに隠れない部分（地図を見る領域）
  function area() {
    const cw = window.innerWidth, ch = window.innerHeight;
    const wide = cw > 1000;
    const padL = wide ? 260 : 12, padR = wide ? 390 : 12, padT = 48, padB = wide ? 48 : Math.round(ch * 0.46);
    return { w: cw - padL - padR, h: ch - padT - padB, cx: padL + (cw - padL - padR) / 2, cy: padT + (ch - padT - padB) / 2 };
  }
  function frameRect() {
    const [aw, ah] = S.frame;
    const A = area();
    const s = Math.min(1, (SHOW * A.w) / aw, (SHOW * A.h) / ah);
    const dw = aw * s, dh = ah * s;
    const left = A.cx - dw / 2, top = A.cy - dh / 2;
    return { left, top, width: dw, height: dh, right: left + dw, bottom: top + dh, scale: s, cx: A.cx, cy: A.cy };
  }
  function frameBBox() {
    const r = frameRect();
    const tl = map.unproject([r.left, r.top]);
    const br = map.unproject([r.right, r.bottom]);
    return [tl.lng, br.lat, br.lng, tl.lat];
  }
  function layoutFrame() {
    const A = area();
    const showFrame = S.mode === "frame" && !locked;
    frameEl.hidden = !showFrame;
    crossEl.hidden = !(S.mode === "overlap" && !locked);
    Object.assign(crossEl.style, { left: `${A.cx}px`, top: `${A.cy}px` });
    if (!showFrame) return;
    const r = frameRect();
    Object.assign(frameEl.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    $("frame-label").textContent = `最低表示範囲 ${S.frame[0]}×${S.frame[1]}px` + (r.scale < 1 ? `（画面に合わせて ${Math.round(r.scale * 100)}% で表示）` : "");
  }

  // 枠のドラッグ：中心を動かさずに、中心からの距離で幅・高さを決める
  let drag = null;
  frameEl.addEventListener("pointerdown", (e) => {
    const h = e.target.dataset && e.target.dataset.h;
    if (!h) return;
    e.preventDefault();
    const r = frameRect();
    drag = { h, s: r.scale, cx: r.cx, cy: r.cy, ratio: r.width / r.height };
    frameEl.setPointerCapture(e.pointerId);
  });
  frameEl.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const A = area();
    const cur = frameRect();
    let w = 2 * Math.abs(e.clientX - drag.cx), hh = 2 * Math.abs(e.clientY - drag.cy);
    if (drag.h === "e") hh = cur.height;
    if (drag.h === "s") w = cur.width;
    if (S.lock) {
      if (drag.h === "e") hh = w / drag.ratio;
      else if (drag.h === "s") w = hh * drag.ratio;
      else if (w / drag.ratio > hh) hh = w / drag.ratio; else w = hh * drag.ratio;
    }
    const k = Math.min(1, (SHOW * A.w) / w, (SHOW * A.h) / hh);   // 表示域からはみ出さない
    w = Math.max(60, w * k); hh = Math.max(60, hh * k);
    S.frame = [Math.round(w / drag.s), Math.round(hh / drag.s)];
    $("c-w").value = S.frame[0]; $("c-h").value = S.frame[1];
    $("f-size").value = "free";
    layoutFrame();
    onMove();
  });
  const endDrag = () => { if (drag) { drag = null; refreshAll(); } };
  frameEl.addEventListener("pointerup", endDrag);
  frameEl.addEventListener("pointercancel", endDrag);

  // ---------- 現在の入力（固定中は固定した値） ----------
  function liveInputs() {
    if (locked) return locked.input;
    if (S.mode === "frame") return { mode: "frame", bbox: frameBBox(), frame: { w: S.frame[0], h: S.frame[1] } };
    const A = area();
    const c = map.unproject([A.cx, A.cy]);
    return { mode: "overlap", center: [c.lng, c.lat], mpp: C.mppFromZoom(map.getZoom(), c.lat) };
  }
  const currentScene = () => Object.assign({ name: "現在", devs: devsNow() }, liveInputs());

  // ---------- 判定・読み取り ----------
  const sourceNote = (a) => (a.source === "A可" ? "手法Aで足りる" : a.source === "Bが必要" ? "手法B（地理院タイル）が必要" : "Bでも精度の限界（これ以上は細かくならない）");
  function verdictHTML(a) {
    if (a.window) {
      return `<div class="verdict">窓 <b>${a.window.name}（${a.window.title}）</b> で足りる
        <small>最大範囲が窓に収まり、最も細かい縮尺でも簡略化の誤差は約 ${f2(a.window.errPx)}px。載る層：${esc(a.window.layers)}</small></div>`;
    }
    const c = a.crop;
    const why = a.windows.some((x) => x.inside) ? "窓の細かさが足りない" : "窓の範囲の外";
    return `<div class="verdict crop">場面用の詳細地図が必要（${why}）
      <small>切り出し範囲 ${f1(c.widthKm)}×${f1(c.heightKm)} km（最大範囲＋余白 ${cfg.marginPct}%）、簡略化 ${f4(c.tolDeg)}°（約${f1(c.tolM)} m）</small></div>`;
  }
  const ratioText = (w, h) => (w >= h ? `${f2(w / h)} : 1` : `1 : ${f2(h / w)}`);
  // 幅・高さを決めている端末の名前
  const limiting = (items, key, pick) => { const v = pick(...items.map((i) => i[key])); return items.filter((i) => i[key] === v).map((i) => i.name).join("・"); };

  function renderReadout() {
    const sc = currentScene();
    const a = analysisOf(sc);
    const e = a.ext;
    const widths = e.items.map((i) => ({ ...i, kw: C.spanM(i.bbox)[0], kh: C.spanM(i.bbox)[1] }));
    let by = "";
    if (sc.mode === "overlap" && widths.length > 1) {
      by = `<br><small>幅：${esc(limiting(widths, "kw", Math.min))}／高さ：${esc(limiting(widths, "kh", Math.min))} で決まる</small>`;
    }
    const maxBy = sc.mode === "overlap" && widths.length > 1 ? `<br><small>幅：${esc(limiting(widths, "kw", Math.max))}／高さ：${esc(limiting(widths, "kh", Math.max))} で決まる</small>` : "";
    const scale = sc.mode === "overlap"
      ? `<dt>拡大率</dt><dd>1px = ${f1(e.mpp0)} m ／ 倍率 ${f2(a.zoomML)}（地理院 ${f2(a.zoomGSI)}）<br><small>全端末で同じ</small></dd>`
      : `<dt>最も細かい</dt><dd>1px = ${f1(e.mppMin)} m ／ 倍率 ${f2(a.zoomML)}（地理院 ${f2(a.zoomGSI)}）<br>${esc(e.fine.name)}</dd>`;
    $("readout").innerHTML = `
      <dt>中心</dt><dd>${f4(e.center[1])}, ${f4(e.center[0])}</dd>
      <dt><i class="k-min"></i>最低範囲</dt><dd>${f1(a.minKm[0])} × ${f1(a.minKm[1])} km（縦横比 ${ratioText(a.minKm[0], a.minKm[1])}）<br><small>必ず含める${sc.mode === "overlap" ? "（全端末の重複）" : ""}</small>${by}</dd>
      <dt><i class="k-max"></i>最大範囲</dt><dd>${f1(a.maxKm[0])} × ${f1(a.maxKm[1])} km<br><small>余白として用意（最低範囲の外に 左右 最大 ${f1(e.ovX)} km／上下 最大 ${f1(e.ovY)} km）</small>${maxBy}</dd>
      ${scale}
      <dt>元データ</dt><dd>${sourceNote(a)}</dd>
      ${verdictHTML(a)}`;
    $("dev-table").innerHTML = `<table><tr><th>端末</th><th>px</th><th>m/px</th><th>倍率</th><th>範囲km</th><th>はみ出し(片側km)</th></tr>${e.items.map((i) => {
      const [w, h] = C.spanM(i.bbox);
      const ov = i.ovX < 0.05 && i.ovY < 0.05 ? "—" : `${i.ovX >= 0.05 ? `左右 ${f1(i.ovX)}` : ""}${i.ovX >= 0.05 && i.ovY >= 0.05 ? " / " : ""}${i.ovY >= 0.05 ? `上下 ${f1(i.ovY)}` : ""}`;
      return `<tr><td>${esc(i.name)}</td><td>${i.w}×${i.h}</td><td>${f1(i.mpp)}</td><td>${f2(i.zoomML)}</td><td>${f1(w / 1000)}×${f1(h / 1000)}</td><td class="ov">${ov}</td></tr>`;
    }).join("")}</table>`;
    renderDiagram(a);
    return a;
  }

  // ---------- 図：最低範囲・最大範囲・端末ごとの関係（画面に収まるよう自動で縮尺を変える） ----------
  function renderDiagram(a) {
    const e = a.ext;
    const rect = (b) => { const [w, h] = C.spanM(b); return { w: w / 1000, h: h / 1000 }; };   // 全て中心が同じなので、大きさだけで描ける
    const mx = rect(e.max), mn = rect(e.min);
    const pad = Math.max(mx.w, mx.h) * 0.12;
    const vw = mx.w + pad * 2, vh = mx.h + pad * 2;
    const fs = Math.max(vw, vh) * 0.034;
    const R = (r, cls, extra = "") => `<rect x="${-r.w / 2}" y="${-r.h / 2}" width="${r.w}" height="${r.h}" class="${cls}" ${extra}/>`;
    const parts = [R(mx, "d-max")];
    e.items.forEach((i) => { const r = rect(i.bbox); parts.push(R(r, "d-dev")); parts.push(`<text x="${-r.w / 2 + fs * 0.4}" y="${-r.h / 2 + fs * 1.2}" font-size="${fs * 0.85}" class="d-t">${esc(i.name)}</text>`); });
    parts.push(R(mn, "d-min"));
    parts.push(`<text x="${-mn.w / 2 + fs * 0.4}" y="${mn.h / 2 - fs * 0.5}" font-size="${fs}" class="d-tmin">最低 ${f1(mn.w)}×${f1(mn.h)}km</text>`);
    parts.push(`<text x="${mx.w / 2 - fs * 0.4}" y="${mx.h / 2 - fs * 0.5}" font-size="${fs}" class="d-tmax" text-anchor="end">最大 ${f1(mx.w)}×${f1(mx.h)}km</text>`);
    $("diagram").setAttribute("viewBox", `${-vw / 2} ${-vh / 2} ${vw} ${vh}`);
    $("diagram").innerHTML = parts.join("");
  }

  // ---------- 地図上の重ね描き ----------
  const rectCoords = (b) => [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]];
  const feature = (b, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: rectCoords(b) } });
  let overlayReady = false;

  function addKindLayers(prefix, source) {
    map.addLayer({ id: `${prefix}-margin`, type: "fill", source, filter: ["==", ["get", "kind"], "margin"], paint: { "fill-color": COLOR.max, "fill-opacity": 0.1 } });
    const specs = [
      ["window", { "line-dasharray": [3, 2], "line-width": 1.2 }],
      ["dev", { "line-width": 1, "line-opacity": 0.55 }],
      ["max", { "line-width": 2.4 }],
      ["min", { "line-width": 2.4 }],
      ["crop", { "line-dasharray": [1.5, 1.5], "line-width": 1.5 }],
      ["scene", { "line-width": 1.2, "line-opacity": 0.8 }],
    ];
    for (const [kind, paint] of specs) {
      map.addLayer({ id: `${prefix}-${kind}`, type: "line", source, filter: ["==", ["get", "kind"], kind], paint: { "line-color": ["get", "color"], ...paint } });
    }
  }

  // ラベル（MapLibre の Marker）。作り直さず使い回す
  function makePool() {
    const items = [];
    let used = 0;
    return {
      begin() { used = 0; },
      put(lng, lat, text, color, small) {
        let it = items[used];
        if (!it) {
          const el = document.createElement("div");
          it = { el, m: new maplibregl.Marker({ element: el, anchor: "top-left" }).setLngLat([lng, lat]).addTo(map), on: true };
          items[used] = it;
        }
        it.el.classList.add("fm-label");   // className を上書きすると、Marker 自身のクラスが消える
        it.el.classList.toggle("small", !!small);
        it.el.style.color = color;
        it.el.textContent = text;
        it.m.setLngLat([lng, lat]);
        if (!it.on) { it.el.style.display = ""; it.on = true; }
        used++;
      },
      end() { for (let i = used; i < items.length; i++) if (items[i].on) { items[i].el.style.display = "none"; items[i].on = false; } },
    };
  }
  const poolLive = makePool(), poolScene = makePool();

  function initOverlay() {
    if (overlayReady) return;
    map.addSource("fm-src", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addSource("fm-live", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    addKindLayers("fm", "fm-src");
    addKindLayers("fl", "fm-live");
    overlayReady = true;
    refreshOverlay(); refreshLive();
  }

  // 1つの場面（または現在の範囲）の枠を features に足す
  function addExtents(feats, pool, a, opt) {
    const e = a.ext;
    // 余白（最大範囲から最低範囲を抜いた部分）を薄く塗る
    const ring = (b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]];
    const same = e.max.every((v, i) => Math.abs(v - e.min[i]) < 1e-9);
    if (!same) feats.push({ type: "Feature", properties: { kind: "margin", color: COLOR.max }, geometry: { type: "Polygon", coordinates: [ring(e.max), ring(e.min).reverse()] } });
    feats.push(feature(e.max, { kind: "max", color: COLOR.max }));
    feats.push(feature(e.min, { kind: "min", color: COLOR.min }));
    if (opt.dev) e.items.forEach((i) => { feats.push(feature(i.bbox, { kind: "dev", color: COLOR.dev })); });
    if (opt.crop && a.crop) feats.push(feature(a.crop.bbox, { kind: "crop", color: COLOR.crop }));
    pool.put(e.max[0], e.max[3], `${opt.title}最大範囲（余白込み）`, COLOR.max);
    pool.put(e.min[0], e.min[3], `${opt.title}最低範囲（必ず含める）`, COLOR.min);
    if (opt.dev) e.items.forEach((i) => pool.put(i.bbox[0], i.bbox[3], i.name, COLOR.dev, true));
  }

  function refreshLive() {
    if (!overlayReady) return;
    const feats = [];
    poolLive.begin();
    addExtents(feats, poolLive, analysisOf(currentScene()), { dev: $("s-dev").checked, crop: false, title: "" });
    poolLive.end();
    map.getSource("fm-live").setData({ type: "FeatureCollection", features: feats });
  }

  function refreshOverlay() {
    if (!overlayReady) return;
    const feats = [];
    poolScene.begin();
    if ($("s-win").checked) {
      for (const w of C.WINDOWS) { feats.push(feature(w.bbox, { kind: "window", color: w.color })); poolScene.put(w.bbox[0], w.bbox[3], `窓 ${w.name}`, w.color); }
    }
    if ($("s-scene").checked) {
      scenes.forEach((s, i) => {
        const a = analysisOf(s);
        if (s.mode === "frame") feats.push(feature(s.bbox, { kind: "scene", color: COLOR.scene }));
        addExtents(feats, poolScene, a, { dev: $("s-dev").checked, crop: $("s-crop").checked, title: `${i + 1} ${s.name} ` });
      });
    }
    poolScene.end();
    map.getSource("fm-src").setData({ type: "FeatureCollection", features: feats });
  }

  // ---------- 固定して引いて見る ----------
  $("b-lock").addEventListener("click", () => {
    if (!locked) {
      const input = liveInputs();
      locked = { input, cam: { center: map.getCenter(), zoom: map.getZoom() } };
      const a = analysisOf(Object.assign({ devs: devsNow() }, input));
      const A = area();
      layoutFrame();
      map.fitBounds([[a.ext.max[0], a.ext.max[1]], [a.ext.max[2], a.ext.max[3]]], {
        padding: { left: A.cx - A.w / 2 + 16, right: window.innerWidth - (A.cx + A.w / 2) + 16, top: A.cy - A.h / 2 + 16, bottom: window.innerHeight - (A.cy + A.h / 2) + 16 },
        duration: 900, essential: true,
      });
    } else {
      const cam = locked.cam;
      locked = null;
      layoutFrame();
      map.easeTo({ center: cam.center, zoom: cam.zoom, duration: 900 });
    }
    syncLockUI();
    refreshAll();
  });
  function syncLockUI() {
    $("b-lock").textContent = locked ? "固定を解除して、元の位置に戻る" : "固定して、全体を引いて見る";
    $("b-lock").classList.toggle("on", !!locked);
    $("lock-note").hidden = !locked;
  }

  // ---------- 場面の一覧 ----------
  function renderScenes() {
    const ul = $("scenes");
    if (!scenes.length) { ul.innerHTML = '<li class="empty">まだない。範囲を合わせて登録する。</li>'; return; }
    ul.innerHTML = scenes.map((s, i) => {
      const a = analysisOf(s);
      const badge = a.window ? `<span class="badge win">窓 ${a.window.name}</span>` : '<span class="badge crop">切り出し</span>';
      const multi = a.ext.items.length > 1;
      const how = s.mode === "overlap" ? "重複" : "枠";
      const sub = multi
        ? `最低 ${f1(a.minKm[0])}×${f1(a.minKm[1])} ／ 最大 ${f1(a.maxKm[0])}×${f1(a.maxKm[1])} km ／ 最細 ${f1(a.ext.mppMin)}m/px（${a.ext.items.length}端末・${how}）`
        : `${f1(a.widthKm)}×${f1(a.heightKm)}km ／ ${f1(a.mpp)}m/px ／ GSI z${f1(a.zoomGSI)}`;
      return `<li data-i="${i}"><span class="nm" title="この範囲に移動し、設定を読み込む">${i + 1}. ${esc(s.name)}${badge}</span>
        <button type="button" data-act="upd" title="今の範囲と設定で上書き">更新</button><button type="button" data-act="del">削除</button>
        <span class="sub">${sub}</span></li>`;
    }).join("");
  }

  function goTo(s) {
    // 場面の設定を画面に戻す
    const keyOf = (d) => (DEV.find((x) => x.w === d.w && x.h === d.h) || {}).key;
    locked = null; syncLockUI();
    S.mode = s.mode;
    if (s.frame) S.frame = [s.frame.w, s.frame.h];
    S.devs = new Set();
    s.devs.forEach((d) => { const k = keyOf(d); if (k) S.devs.add(k); else { S.custom = [d.w, d.h]; S.devs.add("custom"); } });
    syncControls();
    layoutFrame();
    if (s.mode === "frame") {
      const r = frameRect();
      map.fitBounds([[s.bbox[0], s.bbox[1]], [s.bbox[2], s.bbox[3]]], {
        padding: { left: r.left, right: window.innerWidth - r.right, top: r.top, bottom: window.innerHeight - r.bottom },
        duration: 900, essential: true, maxZoom: 17,
      });
    } else {
      const A = area();
      map.easeTo({ center: s.center, zoom: C.zoomFromMpp(s.mpp, s.center[1]), offset: [A.cx - window.innerWidth / 2, A.cy - window.innerHeight / 2], duration: 900, essential: true });
    }
    save();
  }

  const fresh = (name) => Object.assign({ name, devs: devsNow() }, liveInputs());
  $("scenes").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-i]");
    if (!li) return;
    const i = +li.dataset.i, s = scenes[i];
    const act = e.target.dataset.act;
    if (act === "del") { scenes.splice(i, 1); refreshAll(); }
    else if (act === "upd") { scenes[i] = fresh(s.name); refreshAll(); }
    else if (e.target.classList.contains("nm")) goTo(s);
  });
  $("f-add").addEventListener("click", () => {
    const name = $("f-name").value.trim() || `場面${scenes.length + 1}`;
    scenes.push(fresh(name));
    $("f-name").value = "";
    refreshAll();
  });

  // ---------- 入力欄のイベント ----------
  const onSettings = () => { layoutFrame(); refreshAll(); };
  $("f-size").addEventListener("change", (e) => {
    const d = DEV.find((x) => x.key === e.target.value);
    if (d) S.frame = [d.w, d.h];
    syncControls(); onSettings();
  });
  const clampPx = (v, fallback, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v) || fallback));
  ["c-w", "c-h"].forEach((id) => $(id).addEventListener("change", () => {
    S.frame = [clampPx(+$("c-w").value, S.frame[0], 100, 5000), clampPx(+$("c-h").value, S.frame[1], 100, 5000)];
    syncControls(); onSettings();
  }));
  $("f-lock").addEventListener("change", (e) => { S.lock = e.target.checked; save(); });
  document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener("change", () => {
    if (!r.checked) return;
    S.mode = r.value;
    if (locked) { locked = null; syncLockUI(); }   // 決め方を変えたら、固定は外す
    syncControls(); onSettings();
  }));
  $("devs").addEventListener("change", (e) => {
    if (e.target.type === "checkbox") {
      if (e.target.checked) S.devs.add(e.target.value); else S.devs.delete(e.target.value);
    } else if (e.target.id === "d-w" || e.target.id === "d-h") {
      S.custom = [clampPx(+$("d-w").value, S.custom[0], 200, 5000), clampPx(+$("d-h").value, S.custom[1], 200, 5000)];
      syncControls();
    }
    onSettings();
  });
  [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => {
    $(id).addEventListener("change", (e) => { const v = parseFloat(e.target.value); if (v > 0 || (key === "marginPct" && v === 0)) cfg[key] = v; refreshAll(); });
  });
  ["s-win", "s-dev", "s-scene", "s-crop"].forEach((id) => $(id).addEventListener("change", () => { refreshOverlay(); refreshLive(); }));
  $("s-dim").addEventListener("change", (e) => frameEl.classList.toggle("nodim", !e.target.checked));

  // ---------- 書き出し ----------
  const modeName = (m) => (m === "overlap" ? "重複範囲" : "枠で指定");
  function markdown() {
    const rows = scenes.map((s, i) => {
      const a = analysisOf(s);
      const crop = a.crop
        ? `${f4(a.crop.bbox[0])},${f4(a.crop.bbox[1])} – ${f4(a.crop.bbox[2])},${f4(a.crop.bbox[3])}（${f1(a.crop.widthKm)}×${f1(a.crop.heightKm)}km、簡略化${f4(a.crop.tolDeg)}°）`
        : "—";
      const devs = s.devs.length ? s.devs.map(labelOf).join("、") : "（枠のみ）";
      return `| ${i + 1} | ${s.name} | ${f4(a.ext.center[1])}, ${f4(a.ext.center[0])} | ${modeName(s.mode)} | ${devs} | ${f1(a.minKm[0])}×${f1(a.minKm[1])} | ${f1(a.maxKm[0])}×${f1(a.maxKm[1])} | 左右${f1(a.ext.ovX)} / 上下${f1(a.ext.ovY)} | ${f1(a.ext.mppMin)} | ${f2(a.zoomML)} / ${f2(a.zoomGSI)} | ${a.window ? a.window.name : "（なし）"} | ${crop} | ${a.source} |`;
    });
    return [
      `<!-- 判定の目安：粗さの許容 ${cfg.acceptPx}px / 切り出しの誤差 ${cfg.cropTolPx}px / 余白 ${cfg.marginPct}% -->`,
      "| # | 場面 | 中心(緯度, 経度) | 最低範囲の決め方 | 端末(px) | 最低範囲(km) | 最大範囲(km) | はみ出し(片側 km) | 最細 m/px | 最細の倍率 dark-map / 地理院 | 使う窓 | 切り出し範囲（西南 – 東北） | 元データ |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
    ].join("\n");
  }
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  $("io-md").addEventListener("click", () => { $("io").value = markdown(); $("io").select(); });
  $("io-json").addEventListener("click", () => {
    $("io").value = JSON.stringify({
      cfg,
      scenes: scenes.map((s) => (s.mode === "overlap"
        ? { name: s.name, mode: s.mode, center: s.center.map(r5), mpp: Math.round(s.mpp * 1000) / 1000, devs: s.devs }
        : { name: s.name, mode: s.mode, frame: s.frame, devs: s.devs, bbox: s.bbox.map(r5) })),
    }, null, 1);
    $("io").select();
  });
  $("io-load").addEventListener("click", () => {
    try {
      const d = JSON.parse($("io").value);
      if (!Array.isArray(d.scenes)) throw new Error("scenes がない");
      scenes = d.scenes.filter((s) => s && ((Array.isArray(s.bbox) && s.bbox.length === 4) || (s.mode === "overlap" && s.center && s.mpp))).map(normalize);
      if (d.cfg) Object.assign(cfg, d.cfg);
      syncControls(); refreshAll();
    } catch (err) { alert(`読み込めなかった：${err.message}`); }
  });
  $("io-clear").addEventListener("click", () => { if (confirm("登録した場面を全部消す？")) { scenes = []; refreshAll(); } });

  // ---------- 更新 ----------
  let queued = false;
  const onMove = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; renderReadout(); refreshLive(); });
  };
  function refreshAll() { renderReadout(); renderScenes(); refreshOverlay(); refreshLive(); save(); }

  load();
  buildControls();
  layoutFrame();
  syncLockUI();
  map.on("move", () => { if (!locked) onMove(); });
  window.addEventListener("resize", () => { layoutFrame(); renderReadout(); refreshLive(); });
  refreshAll();
  if (map.isStyleLoaded()) initOverlay(); else map.once("load", initOverlay);
  window.__frames = { S, scenes: () => scenes, analysisOf, currentScene, markdown, isLocked: () => !!locked };
})();

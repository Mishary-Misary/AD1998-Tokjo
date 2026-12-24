/*
 * 表示範囲モックアップ。dark-map（app.js が作る map）の上に、
 * 「記事の地図に出る範囲」の枠を重ね、その範囲から使う窓・取る地図を判定する。
 * 複数の端末で同じ場面を表示する場合の「最低表示範囲」「最大表示範囲」も同時に出す。
 * 計算は frame-calc.js。
 */
(() => {
  const map = window.darkMap;
  const C = window.FrameCalc;
  const $ = (id) => document.getElementById(id);
  const KEY = "tokjo-frame-scenes-v3";
  const KEY_V2 = "tokjo-frame-scenes-v2";
  const KEY_V1 = "tokjo-frame-scenes-v1";

  const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2), f4 = (n) => n.toFixed(4);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COLOR = { min: "#5be28f", max: "#ffa94a", crop: "#c58bff", scene: "#6fa8ff", dev: "#8d9aa8" };

  // ---------- 端末 ----------
  const DEV = C.DEVICES.map((d) => ({ key: d.key, name: d.name, w: d.w, h: d.h }));
  const CUSTOM = { key: "custom", name: "任意", w: 1280, h: 720 };

  // ---------- 状態 ----------
  // 現在の設定（画面の枠・場面の登録に使う）。frame は青い枠の大きさ(px)＝最低表示範囲の形
  const S = { frame: [1366, 768], mode: "fit", devs: new Set(["phone-p", "tab-l", "laptop", "fhd"]), custom: [CUSTOM.w, CUSTOM.h], lock: false };
  const cfg = { acceptPx: C.DEFAULTS.acceptPx, cropTolPx: C.DEFAULTS.cropTolPx, marginPct: C.DEFAULTS.marginPct };
  let scenes = [];

  const dimsOf = (key) => {
    if (key === "custom") return { name: "任意", w: S.custom[0], h: S.custom[1] };
    const d = DEV.find((x) => x.key === key);
    return { name: d.name, w: d.w, h: d.h };
  };
  const labelOf = (d) => `${d.name} ${d.w}×${d.h}`;
  // 画面の設定 → 場面に保存する形（キーではなく寸法で持つ）
  const resolved = () => ({ frame: { w: S.frame[0], h: S.frame[1] }, devs: [...S.devs].map(dimsOf), mode: S.mode });

  const seeds = () => {
    const frame = { w: 720, h: 480 };
    const mk = (name, c, z) => ({ name, frame, devs: [{ name: "PC 記事内", w: 720, h: 480 }], mode: "fit", bbox: C.bboxFromCenterZoom(c, z, frame.w, frame.h) });
    return [
      mk("例：日本全体", [137.5, 37.6], 4.9),
      mk("例：関東", [139.7, 35.9], 7.6),
      mk("例：23区", [139.75, 35.66], 10.3),
      mk("例：都心", [139.75, 35.69], 11.8),
    ];
  };

  const OLD_SIZES = { pc: ["PC 記事内", 720, 480], wide: ["横長", 960, 540], phone: ["スマホ 記事内", 360, 480], square: ["正方形", 600, 600] };
  const normalize = (s) => {
    const mode = s.mode === "fixed" ? "fixed" : "fit";
    const bbox = s.bbox.map(Number);
    const name = String(s.name || "場面");
    if (s.frame && s.devs) return { name, frame: s.frame, devs: s.devs, mode, bbox };
    if (s.ref && s.devs) return { name, frame: { w: s.ref.w, h: s.ref.h }, devs: s.devs, mode, bbox };   // 旧形式（基準端末）
    const o = OLD_SIZES[s.art] || OLD_SIZES.pc;   // さらに旧い形式（表示サイズ1つ）
    return { name, frame: { w: o[1], h: o[2] }, devs: [{ name: o[0], w: o[1], h: o[2] }], mode: "fit", bbox };
  };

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
        if (d.S) { S.frame = d.S.frame || S.frame; S.mode = d.S.mode; S.devs = new Set(d.S.devs); S.custom = d.S.custom || S.custom; S.lock = !!d.S.lock; }
        Object.assign(cfg, d.cfg || {});
        return;
      }
      for (const k of [KEY_V2, KEY_V1]) {   // 古い形式の保存があれば引き継ぐ（場面だけ）
        const old = JSON.parse(localStorage.getItem(k) || "null");
        if (old && Array.isArray(old.scenes)) { scenes = old.scenes.map(normalize); Object.assign(cfg, old.cfg || {}); return; }
      }
    } catch (e) { /* 無視 */ }
    scenes = seeds();
  }

  // ---------- 入力欄の組み立て ----------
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
    [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => { $(id).value = cfg[key]; });
  }

  // ---------- 枠の位置と大きさ ----------
  const frameEl = $("frame");
  function area() {
    const cw = window.innerWidth, ch = window.innerHeight;
    const wide = cw > 1000;
    const padL = wide ? 260 : 12, padR = wide ? 390 : 12, padT = 40, padB = wide ? 40 : Math.round(ch * 0.46);
    return { padL, padT, w: cw - padL - padR - 24, h: ch - padT - padB - 24, cx: padL + (cw - padL - padR) / 2, cy: padT + (ch - padT - padB) / 2 };
  }
  function frameRect() {
    const [aw, ah] = S.frame;
    const A = area();
    const s = Math.min(1, A.w / aw, A.h / ah);
    const dw = aw * s, dh = ah * s;
    const left = A.cx - dw / 2, top = A.cy - dh / 2;
    return { left, top, width: dw, height: dh, right: left + dw, bottom: top + dh, scale: s, cx: A.cx, cy: A.cy };
  }
  function currentBBox() {
    const r = frameRect();
    const tl = map.unproject([r.left, r.top]);
    const br = map.unproject([r.right, r.bottom]);
    return [tl.lng, br.lat, br.lng, tl.lat];
  }
  function layoutFrame() {
    const r = frameRect();
    Object.assign(frameEl.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    $("frame-label").textContent = `最低表示範囲 ${S.frame[0]}×${S.frame[1]}px` + (r.scale < 1 ? `（画面に収まらないので ${Math.round(r.scale * 100)}% で表示）` : "");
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
    let w = 2 * Math.abs(e.clientX - drag.cx), hh = 2 * Math.abs(e.clientY - drag.cy);
    if (drag.h === "e") hh = frameRect().height;
    if (drag.h === "s") w = frameRect().width;
    if (S.lock) {
      if (drag.h === "e") hh = w / drag.ratio;
      else if (drag.h === "s") w = hh * drag.ratio;
      else if (w / drag.ratio > hh) hh = w / drag.ratio; else w = hh * drag.ratio;
    }
    const k = Math.min(1, A.w / w, A.h / hh);   // 画面からはみ出さない
    w *= k; hh *= k;
    w = Math.max(60, w); hh = Math.max(60, hh);
    S.frame = [Math.round(w / drag.s), Math.round(hh / drag.s)];
    $("c-w").value = S.frame[0]; $("c-h").value = S.frame[1];
    $("f-size").value = "free";
    layoutFrame();
    onMove();
  });
  const endDrag = () => { if (drag) { drag = null; refreshAll(); } };
  frameEl.addEventListener("pointerup", endDrag);
  frameEl.addEventListener("pointercancel", endDrag);

  // ---------- 判定 ----------
  const analysisOf = (s) => C.analyzeMulti(s.bbox, s.frame, s.devs, s.mode, cfg);
  const currentScene = () => Object.assign({ name: "現在", bbox: currentBBox() }, resolved());

  function sourceNote(a) {
    if (a.source === "A可") return "手法Aで足りる";
    if (a.source === "Bが必要") return "手法B（地理院タイル）が必要";
    return "Bでも精度の限界（これ以上は細かくならない）";
  }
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
  function renderReadout() {
    const sc = currentScene();
    const a = analysisOf(sc);
    const e = a.ext;
    const scale = sc.mode === "fixed" ? `<dt>枠の縮尺</dt><dd>1px = ${f1(e.mpp0)} m（全端末で同じ）</dd>` : "";
    $("readout").innerHTML = `
      <dt>中心</dt><dd>${f4(e.center[1])}, ${f4(e.center[0])}</dd>
      <dt><i class="k-min"></i>最低範囲</dt><dd>${f1(a.minKm[0])} × ${f1(a.minKm[1])} km（縦横比 ${ratioText(a.minKm[0], a.minKm[1])}）<br>必ず含める</dd>
      <dt><i class="k-max"></i>最大範囲</dt><dd>${f1(a.maxKm[0])} × ${f1(a.maxKm[1])} km<br>余白として用意（最低範囲の外に 左右 最大 ${f1(e.ovX)} km／上下 最大 ${f1(e.ovY)} km）</dd>
      ${scale}
      <dt>最も細かい</dt><dd>1px = ${f1(e.mppMin)} m ／ 倍率 ${f2(a.zoomML)}（地理院 ${f2(a.zoomGSI)}）<br>${esc(e.fine.name)}</dd>
      <dt>元データ</dt><dd>${sourceNote(a)}</dd>
      ${verdictHTML(a)}`;
    $("dev-table").innerHTML = `<table><tr><th>端末</th><th>px</th><th>m/px</th><th>倍率</th><th>範囲km</th><th>はみ出し(片側km)</th></tr>${e.items.map((i) => {
      const [w, h] = C.spanM(i.bbox);
      const ov = i.ovX < 0.05 && i.ovY < 0.05 ? "—" : `${i.ovX >= 0.05 ? `左右 ${f1(i.ovX)}` : ""}${i.ovX >= 0.05 && i.ovY >= 0.05 ? " / " : ""}${i.ovY >= 0.05 ? `上下 ${f1(i.ovY)}` : ""}`;
      return `<tr><td>${esc(i.name)}</td><td>${i.w}×${i.h}</td><td>${f1(i.mpp)}</td><td>${f2(i.zoomML)}</td><td>${f1(w / 1000)}×${f1(h / 1000)}</td><td class="ov">${ov}</td></tr>`;
    }).join("")}</table>`;
    return a;
  }

  // ---------- 地図上の重ね描き ----------
  const rectCoords = (b) => [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]];
  const feature = (b, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: rectCoords(b) } });
  let overlayReady = false;

  function addKindLayers(prefix, source) {
    map.addLayer({ id: `${prefix}-margin`, type: "fill", source, filter: ["==", ["get", "kind"], "margin"], paint: { "fill-color": COLOR.max, "fill-opacity": 0.1 } });
    const specs = [
      ["window", { "line-dasharray": [3, 2], "line-width": 1.2 }],
      ["dev", { "line-width": 1, "line-opacity": 0.5 }],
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

  // 1つの場面（または現在の枠）の枠を features に足す
  function addExtents(feats, pool, sc, a, opt) {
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
    const sc = currentScene();
    addExtents(feats, poolLive, sc, analysisOf(sc), { dev: $("s-dev").checked, crop: false, title: "" });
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
        feats.push(feature(s.bbox, { kind: "scene", color: COLOR.scene }));
        addExtents(feats, poolScene, s, a, { dev: $("s-dev").checked, crop: $("s-crop").checked, title: `${i + 1} ${s.name} ` });
      });
    }
    poolScene.end();
    map.getSource("fm-src").setData({ type: "FeatureCollection", features: feats });
  }

  // ---------- 場面の一覧 ----------
  function renderScenes() {
    const ul = $("scenes");
    if (!scenes.length) { ul.innerHTML = '<li class="empty">まだない。枠を合わせて登録する。</li>'; return; }
    ul.innerHTML = scenes.map((s, i) => {
      const a = analysisOf(s);
      const badge = a.window ? `<span class="badge win">窓 ${a.window.name}</span>` : '<span class="badge crop">切り出し</span>';
      const multi = a.ext.items.length > 1;
      const sub = multi
        ? `最低 ${f1(a.minKm[0])}×${f1(a.minKm[1])} ／ 最大 ${f1(a.maxKm[0])}×${f1(a.maxKm[1])} km ／ 最細 ${f1(a.ext.mppMin)}m/px（${a.ext.items.length}端末・${s.mode === "fixed" ? "同じ縮尺" : "最低範囲を共有"}）`
        : `${f1(a.widthKm)}×${f1(a.heightKm)}km ／ ${f1(a.mpp)}m/px ／ GSI z${f1(a.zoomGSI)}`;
      return `<li data-i="${i}"><span class="nm" title="この範囲に移動し、設定を読み込む">${i + 1}. ${esc(s.name)}${badge}</span>
        <button type="button" data-act="upd" title="今の枠と設定で上書き">更新</button><button type="button" data-act="del">削除</button>
        <span class="sub">${sub}</span></li>`;
    }).join("");
  }

  function goTo(s) {
    // 場面の設定を画面に戻す
    const keyOf = (d) => (DEV.find((x) => x.w === d.w && x.h === d.h) || {}).key;
    S.frame = [s.frame.w, s.frame.h];
    S.devs = new Set();
    s.devs.forEach((d) => { const k = keyOf(d); if (k) S.devs.add(k); else { S.custom = [d.w, d.h]; S.devs.add("custom"); } });
    S.mode = s.mode;
    syncControls();
    layoutFrame();
    const r = frameRect();
    map.fitBounds([[s.bbox[0], s.bbox[1]], [s.bbox[2], s.bbox[3]]], {
      padding: { left: r.left, right: window.innerWidth - r.right, top: r.top, bottom: window.innerHeight - r.bottom },
      duration: 900, essential: true, maxZoom: 17,
    });
    save();
  }

  $("scenes").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-i]");
    if (!li) return;
    const i = +li.dataset.i, s = scenes[i];
    const act = e.target.dataset.act;
    if (act === "del") { scenes.splice(i, 1); refreshAll(); }
    else if (act === "upd") { Object.assign(s, { bbox: currentBBox() }, resolved()); refreshAll(); }
    else if (e.target.classList.contains("nm")) goTo(s);
  });
  $("f-add").addEventListener("click", () => {
    const name = $("f-name").value.trim() || `場面${scenes.length + 1}`;
    scenes.push(Object.assign({ name, bbox: currentBBox() }, resolved()));
    $("f-name").value = "";
    refreshAll();
  });

  // ---------- 入力欄 ----------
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
  document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener("change", () => { if (r.checked) { S.mode = r.value; onSettings(); } }));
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
  const modeName = (m) => (m === "fixed" ? "同じ縮尺" : "最低範囲を共有");
  function markdown() {
    const rows = scenes.map((s, i) => {
      const a = analysisOf(s);
      const crop = a.crop
        ? `${f4(a.crop.bbox[0])},${f4(a.crop.bbox[1])} – ${f4(a.crop.bbox[2])},${f4(a.crop.bbox[3])}（${f1(a.crop.widthKm)}×${f1(a.crop.heightKm)}km、簡略化${f4(a.crop.tolDeg)}°）`
        : "—";
      const devs = s.devs.length ? s.devs.map(labelOf).join("、") : "（枠のみ）";
      return `| ${i + 1} | ${s.name} | ${f4(a.ext.center[1])}, ${f4(a.ext.center[0])} | ${modeName(s.mode)} | ${s.frame.w}×${s.frame.h} | ${devs} | ${f1(a.minKm[0])}×${f1(a.minKm[1])} | ${f1(a.maxKm[0])}×${f1(a.maxKm[1])} | 左右${f1(a.ext.ovX)} / 上下${f1(a.ext.ovY)} | ${f1(a.ext.mppMin)} | ${f2(a.zoomML)} / ${f2(a.zoomGSI)} | ${a.window ? a.window.name : "（なし）"} | ${crop} | ${a.source} |`;
    });
    return [
      `<!-- 判定の目安：粗さの許容 ${cfg.acceptPx}px / 切り出しの誤差 ${cfg.cropTolPx}px / 余白 ${cfg.marginPct}% -->`,
      "| # | 場面 | 中心(緯度, 経度) | 端末が変わるとき | 枠(px) | 端末(px) | 最低範囲(km) | 最大範囲(km) | はみ出し(片側 km) | 最細 m/px | 最細の倍率 dark-map / 地理院 | 使う窓 | 切り出し範囲（西南 – 東北） | 元データ |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
    ].join("\n");
  }
  const bboxRound = (b) => b.map((v) => Math.round(v * 1e5) / 1e5);
  $("io-md").addEventListener("click", () => { $("io").value = markdown(); $("io").select(); });
  $("io-json").addEventListener("click", () => {
    $("io").value = JSON.stringify({ cfg, scenes: scenes.map((s) => ({ name: s.name, mode: s.mode, frame: s.frame, devs: s.devs, bbox: bboxRound(s.bbox) })) }, null, 1);
    $("io").select();
  });
  $("io-load").addEventListener("click", () => {
    try {
      const d = JSON.parse($("io").value);
      if (!Array.isArray(d.scenes)) throw new Error("scenes がない");
      scenes = d.scenes.filter((s) => s && Array.isArray(s.bbox) && s.bbox.length === 4).map(normalize);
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
  map.on("move", onMove);
  window.addEventListener("resize", () => { layoutFrame(); renderReadout(); refreshLive(); });
  refreshAll();
  if (map.isStyleLoaded()) initOverlay(); else map.once("load", initOverlay);
  window.__frames = { S, scenes: () => scenes, analysisOf, currentBBox, currentScene, markdown };
})();

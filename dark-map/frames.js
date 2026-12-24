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
  const KEY = "tokjo-frame-scenes-v2";
  const KEY_V1 = "tokjo-frame-scenes-v1";

  const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2), f4 = (n) => n.toFixed(4);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COLOR = { min: "#5be28f", max: "#ffa94a", crop: "#c58bff", scene: "#6fa8ff", dev: "#8d9aa8" };

  // ---------- 端末 ----------
  const DEV = C.DEVICES.map((d) => ({ key: d.key, name: d.name, w: d.w, h: d.h }));
  const CUSTOM = { key: "custom", name: "任意", w: 1280, h: 720 };

  // ---------- 状態 ----------
  // 現在の設定（画面の枠・場面の登録に使う）
  const S = { ref: "laptop", mode: "fit", devs: new Set(["phone-p", "laptop", "fhd"]), custom: [CUSTOM.w, CUSTOM.h] };
  const cfg = { acceptPx: C.DEFAULTS.acceptPx, cropTolPx: C.DEFAULTS.cropTolPx, marginPct: C.DEFAULTS.marginPct };
  let scenes = [];

  const dimsOf = (key) => {
    if (key === "custom") return { name: "任意", w: S.custom[0], h: S.custom[1] };
    const d = DEV.find((x) => x.key === key);
    return { name: d.name, w: d.w, h: d.h };
  };
  const labelOf = (d) => `${d.name} ${d.w}×${d.h}`;
  // 画面の設定 → 場面に保存する形（キーではなく寸法で持つ）
  const resolved = () => {
    const keys = new Set(S.devs); keys.add(S.ref);
    return { ref: dimsOf(S.ref), devs: [...keys].map(dimsOf), mode: S.mode };
  };

  const seeds = () => {
    const ref = { name: "PC 記事内", w: 720, h: 480 };
    const mk = (name, c, z) => ({ name, ref, devs: [ref], mode: "fit", bbox: C.bboxFromCenterZoom(c, z, ref.w, ref.h) });
    return [
      mk("例：日本全体", [137.5, 37.6], 4.9),
      mk("例：関東", [139.7, 35.9], 7.6),
      mk("例：23区", [139.75, 35.66], 10.3),
      mk("例：都心", [139.75, 35.69], 11.8),
    ];
  };

  const OLD_SIZES = { pc: ["PC 記事内", 720, 480], wide: ["横長", 960, 540], phone: ["スマホ 記事内", 360, 480], square: ["正方形", 600, 600] };
  const normalize = (s) => {
    if (s.ref && s.devs) return { name: String(s.name || "場面"), ref: s.ref, devs: s.devs, mode: s.mode === "fixed" ? "fixed" : "fit", bbox: s.bbox.map(Number) };
    const o = OLD_SIZES[s.art] || OLD_SIZES.pc;   // 旧形式（表示サイズ1つ）
    const ref = { name: o[0], w: o[1], h: o[2] };
    return { name: String(s.name || "場面"), ref, devs: [ref], mode: "fit", bbox: s.bbox.map(Number) };
  };

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ S: { ref: S.ref, mode: S.mode, devs: [...S.devs], custom: S.custom }, cfg, scenes }));
    } catch (e) { /* 保存できなくても動く */ }
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      if (d && Array.isArray(d.scenes)) {
        scenes = d.scenes.map(normalize);
        if (d.S) { S.ref = d.S.ref; S.mode = d.S.mode; S.devs = new Set(d.S.devs); S.custom = d.S.custom || S.custom; }
        Object.assign(cfg, d.cfg || {});
        return;
      }
      const v1 = JSON.parse(localStorage.getItem(KEY_V1) || "null");
      if (v1 && Array.isArray(v1.scenes)) { scenes = v1.scenes.map(normalize); Object.assign(cfg, v1.cfg || {}); return; }
    } catch (e) { /* 無視 */ }
    scenes = seeds();
  }

  // ---------- 入力欄の組み立て ----------
  function buildControls() {
    const opts = DEV.map((d) => `<option value="${d.key}">${esc(d.name)} ${d.w}×${d.h}</option>`).join("");
    $("f-size").innerHTML = opts + '<option value="custom">任意のサイズ…</option>';
    $("devs").innerHTML = DEV.map((d) => `<label data-k="${d.key}"><input type="checkbox" value="${d.key}"> ${esc(d.name)}<span class="dim"> ${d.w}×${d.h}</span></label>`).join("")
      + '<label class="cu" data-k="custom"><input type="checkbox" value="custom"> 任意 <input type="number" id="d-w" min="200" max="5000" step="10"> × <input type="number" id="d-h" min="200" max="5000" step="10"></label>';
    syncControls();
  }
  function syncControls() {
    $("f-size").value = S.ref;
    $("f-custom").hidden = S.ref !== "custom";
    $("c-w").value = S.custom[0]; $("c-h").value = S.custom[1];
    $("d-w").value = S.custom[0]; $("d-h").value = S.custom[1];
    document.querySelectorAll("#devs input[type=checkbox]").forEach((b) => {
      b.checked = S.devs.has(b.value) || b.value === S.ref;
      b.disabled = b.value === S.ref;   // 基準は外せない
    });
    document.querySelectorAll('input[name="mode"]').forEach((r) => { r.checked = r.value === S.mode; });
    [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => { $(id).value = cfg[key]; });
  }

  // ---------- 枠の位置（基準の端末の大きさ） ----------
  const frameEl = $("frame");
  function frameRect() {
    const { w: aw, h: ah } = dimsOf(S.ref);
    const cw = window.innerWidth, ch = window.innerHeight;
    const wide = cw > 1000;
    const padL = wide ? 260 : 12, padR = wide ? 390 : 12, padT = 40, padB = wide ? 40 : Math.round(ch * 0.46);
    const availW = cw - padL - padR - 24, availH = ch - padT - padB - 24;
    const s = Math.min(1, availW / aw, availH / ah);
    const dw = aw * s, dh = ah * s;
    const left = padL + (cw - padL - padR - dw) / 2;
    const top = padT + (ch - padT - padB - dh) / 2;
    return { left, top, width: dw, height: dh, right: left + dw, bottom: top + dh, scale: s };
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
    const d = dimsOf(S.ref);
    $("frame-label").textContent = `基準 ${labelOf(d)}px` + (r.scale < 1 ? `（画面に収まらないので ${Math.round(r.scale * 100)}% で表示）` : "");
  }

  // ---------- 判定 ----------
  const analysisOf = (s) => C.analyzeMulti(s.bbox, s.ref, s.devs, s.mode, cfg);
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
  function renderReadout() {
    const sc = currentScene();
    const a = analysisOf(sc);
    const e = a.ext;
    const refItem = e.items.find((i) => i.w === sc.ref.w && i.h === sc.ref.h);
    $("readout").innerHTML = `
      <dt>中心</dt><dd>${f4(e.center[1])}, ${f4(e.center[0])}</dd>
      <dt><i class="k-min"></i>最低範囲</dt><dd>${f1(a.minKm[0])} × ${f1(a.minKm[1])} km（必ず含める）</dd>
      <dt><i class="k-max"></i>最大範囲</dt><dd>${f1(a.maxKm[0])} × ${f1(a.maxKm[1])} km（余白として用意）</dd>
      <dt>基準の縮尺</dt><dd>1px = ${f1(refItem.mpp)} m ／ 倍率 ${f2(refItem.zoomML)}（地理院 ${f2(refItem.zoomML + 1)}）</dd>
      <dt>最も細かい</dt><dd>1px = ${f1(e.mppMin)} m ／ 倍率 ${f2(a.zoomML)}（地理院 ${f2(a.zoomGSI)}）<br>${esc(e.fine.name)}</dd>
      <dt>元データ</dt><dd>${sourceNote(a)}</dd>
      ${verdictHTML(a)}`;
    $("dev-table").innerHTML = `<table><tr><th>端末</th><th>px</th><th>m/px</th><th>倍率</th><th>範囲km</th></tr>${e.items.map((i) => {
      const [w, h] = C.spanM(i.bbox);
      return `<tr><td>${esc(i.name)}</td><td>${i.w}×${i.h}</td><td>${f1(i.mpp)}</td><td>${f2(i.zoomML)}</td><td>${f1(w / 1000)}×${f1(h / 1000)}</td></tr>`;
    }).join("")}</table>`;
    return a;
  }

  // ---------- 地図上の重ね描き ----------
  const rectCoords = (b) => [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]];
  const feature = (b, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: rectCoords(b) } });
  let overlayReady = false;

  function addKindLayers(prefix, source) {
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
    feats.push(feature(e.max, { kind: "max", color: COLOR.max }));
    feats.push(feature(e.min, { kind: "min", color: COLOR.min }));
    if (opt.dev) e.items.forEach((i) => { feats.push(feature(i.bbox, { kind: "dev", color: COLOR.dev })); });
    if (opt.crop && a.crop) feats.push(feature(a.crop.bbox, { kind: "crop", color: COLOR.crop }));
    pool.put(e.max[0], e.max[3], `${opt.title}最大範囲`, COLOR.max);
    pool.put(e.min[0], e.min[3], `${opt.title}最低範囲`, COLOR.min);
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
        ? `最低 ${f1(a.minKm[0])}×${f1(a.minKm[1])} ／ 最大 ${f1(a.maxKm[0])}×${f1(a.maxKm[1])} km ／ 最細 ${f1(a.ext.mppMin)}m/px（${a.ext.items.length}端末・${s.mode === "fixed" ? "同じ縮尺" : "最低に合わせる"}）`
        : `${esc(labelOf(s.ref))} ${f1(a.widthKm)}×${f1(a.heightKm)}km ／ ${f1(a.mpp)}m/px ／ GSI z${f1(a.zoomGSI)}`;
      return `<li data-i="${i}"><span class="nm" title="この範囲に移動し、設定を読み込む">${i + 1}. ${esc(s.name)}${badge}</span>
        <button type="button" data-act="upd" title="今の枠と設定で上書き">更新</button><button type="button" data-act="del">削除</button>
        <span class="sub">${sub}</span></li>`;
    }).join("");
  }

  function goTo(s) {
    // 場面の設定を画面に戻す
    const keyOf = (d) => (DEV.find((x) => x.w === d.w && x.h === d.h) || {}).key;
    const rk = keyOf(s.ref);
    if (rk) S.ref = rk; else { S.ref = "custom"; S.custom = [s.ref.w, s.ref.h]; }
    S.devs = new Set(s.devs.map(keyOf).filter(Boolean));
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
  $("f-size").addEventListener("change", (e) => { S.ref = e.target.value; syncControls(); onSettings(); });
  document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener("change", () => { if (r.checked) { S.mode = r.value; onSettings(); } }));
  $("devs").addEventListener("change", (e) => {
    if (e.target.type !== "checkbox") return;
    if (e.target.checked) S.devs.add(e.target.value); else S.devs.delete(e.target.value);
    onSettings();
  });
  const setCustom = (w, h) => {
    const W = Math.min(5000, Math.max(200, Math.round(w) || S.custom[0])), H = Math.min(5000, Math.max(200, Math.round(h) || S.custom[1]));
    S.custom = [W, H]; syncControls(); onSettings();
  };
  ["c-w", "c-h"].forEach((id) => $(id).addEventListener("change", () => setCustom(+$("c-w").value, +$("c-h").value)));
  ["d-w", "d-h"].forEach((id) => $("devs").addEventListener("change", (e) => { if (e.target.id === id) setCustom(+$("d-w").value, +$("d-h").value); }));
  [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => {
    $(id).addEventListener("change", (e) => { const v = parseFloat(e.target.value); if (v > 0 || (key === "marginPct" && v === 0)) cfg[key] = v; refreshAll(); });
  });
  ["s-win", "s-dev", "s-scene", "s-crop"].forEach((id) => $(id).addEventListener("change", () => { refreshOverlay(); refreshLive(); }));
  $("s-dim").addEventListener("change", (e) => frameEl.classList.toggle("nodim", !e.target.checked));

  // ---------- 書き出し ----------
  const modeName = (m) => (m === "fixed" ? "同じ縮尺" : "最低に合わせる");
  function markdown() {
    const rows = scenes.map((s, i) => {
      const a = analysisOf(s);
      const crop = a.crop
        ? `${f4(a.crop.bbox[0])},${f4(a.crop.bbox[1])} – ${f4(a.crop.bbox[2])},${f4(a.crop.bbox[3])}（${f1(a.crop.widthKm)}×${f1(a.crop.heightKm)}km、簡略化${f4(a.crop.tolDeg)}°）`
        : "—";
      return `| ${i + 1} | ${s.name} | ${f4(a.ext.center[1])}, ${f4(a.ext.center[0])} | ${labelOf(s.ref)} | ${modeName(s.mode)} | ${s.devs.map(labelOf).join("、")} | ${f1(a.minKm[0])}×${f1(a.minKm[1])} | ${f1(a.maxKm[0])}×${f1(a.maxKm[1])} | ${f1(a.ext.mppMin)} | ${f2(a.zoomML)} / ${f2(a.zoomGSI)} | ${a.window ? a.window.name : "（なし）"} | ${crop} | ${a.source} |`;
    });
    return [
      `<!-- 判定の目安：粗さの許容 ${cfg.acceptPx}px / 切り出しの誤差 ${cfg.cropTolPx}px / 余白 ${cfg.marginPct}% -->`,
      "| # | 場面 | 中心(緯度, 経度) | 基準(px) | 縮尺の扱い | 端末(px) | 最低範囲(km) | 最大範囲(km) | 最細 m/px | 最細の倍率 dark-map / 地理院 | 使う窓 | 切り出し範囲（西南 – 東北） | 元データ |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
    ].join("\n");
  }
  const bboxRound = (b) => b.map((v) => Math.round(v * 1e5) / 1e5);
  $("io-md").addEventListener("click", () => { $("io").value = markdown(); $("io").select(); });
  $("io-json").addEventListener("click", () => {
    $("io").value = JSON.stringify({ cfg, scenes: scenes.map((s) => ({ name: s.name, mode: s.mode, ref: s.ref, devs: s.devs, bbox: bboxRound(s.bbox) })) }, null, 1);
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

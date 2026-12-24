/*
 * 表示範囲モックアップ。dark-map（app.js が作る map）の上に、
 * 「記事の地図に出る範囲」の枠を重ね、その範囲から使う窓・取る地図を判定する。
 * 計算は frame-calc.js。
 */
(() => {
  const map = window.darkMap;
  const C = window.FrameCalc;
  const $ = (id) => document.getElementById(id);
  const KEY = "tokjo-frame-scenes-v1";

  const SIZES = { pc: [720, 480, "PC"], wide: [960, 540, "横長"], phone: [360, 480, "スマホ"], square: [600, 600, "正方形"] };
  const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2), f4 = (n) => n.toFixed(4);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtM = (m) => (m >= 1000 ? `${f1(m / 1000)} km` : `${Math.round(m)} m`);

  // ---------- 状態 ----------
  let art = "pc";
  const cfg = { acceptPx: C.DEFAULTS.acceptPx, cropTolPx: C.DEFAULTS.cropTolPx, marginPct: C.DEFAULTS.marginPct };
  let scenes = [];

  const seeds = () => {
    const [w, h] = SIZES.pc;
    const mk = (name, c, z) => ({ name, art: "pc", bbox: C.bboxFromCenterZoom(c, z, w, h), seed: true });
    return [
      mk("例：日本全体", [137.5, 37.6], 4.9),
      mk("例：関東", [139.7, 35.9], 7.6),
      mk("例：23区", [139.75, 35.66], 10.3),
      mk("例：都心", [139.75, 35.69], 11.8),
    ];
  };

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ art, cfg, scenes })); } catch (e) { /* 保存できなくても動く */ }
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || "null");
      if (d && Array.isArray(d.scenes)) {
        scenes = d.scenes;
        if (SIZES[d.art]) art = d.art;
        Object.assign(cfg, d.cfg || {});
        return;
      }
    } catch (e) { /* 無視 */ }
    scenes = seeds();
  }

  // ---------- 枠の位置 ----------
  const frameEl = $("frame");
  function frameRect() {
    const [aw, ah] = SIZES[art];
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
    const [aw, ah, nm] = SIZES[art];
    $("frame-label").textContent = `${nm} ${aw}×${ah}px` + (r.scale < 1 ? `（画面に収まらないので ${Math.round(r.scale * 100)}% で表示）` : "");
  }

  // ---------- 判定の表示 ----------
  const analysisOf = (bbox, key) => {
    const [aw, ah] = SIZES[key];
    return C.analyze(bbox, aw, ah, cfg);
  };

  function verdictHTML(a) {
    if (a.window) {
      return `<div class="verdict">窓 <b>${a.window.name}（${a.window.title}）</b> で足りる
        <small>簡略化の誤差は約 ${f2(a.window.errPx)}px。載る層：${esc(a.window.layers)}</small></div>`;
    }
    const c = a.crop;
    const why = a.windows.some((x) => x.inside) ? "窓の細かさが足りない" : "窓の範囲の外";
    return `<div class="verdict crop">場面用の詳細地図が必要（${why}）
      <small>切り出し範囲 ${f1(c.widthKm)}×${f1(c.heightKm)} km（余白 ${cfg.marginPct}%込み）、簡略化 ${f4(c.tolDeg)}°（約${f1(c.tolM)} m）</small></div>`;
  }
  function sourceNote(a) {
    if (a.source === "A可") return "手法Aで足りる";
    if (a.source === "Bが必要") return "手法B（地理院タイル）が必要";
    return "Bでも精度の限界（これ以上は細かくならない）";
  }

  function renderReadout() {
    const bbox = currentBBox();
    const a = analysisOf(bbox, art);
    const [aw, ah] = SIZES[art];
    $("readout").innerHTML = `
      <dt>中心</dt><dd>${f4(a.center[1])}, ${f4(a.center[0])}</dd>
      <dt>範囲</dt><dd>${f1(a.widthKm)} × ${f1(a.heightKm)} km</dd>
      <dt>1px</dt><dd>${f1(a.mpp)} m（${aw}px幅で表示）</dd>
      <dt>倍率</dt><dd>dark-map ${f2(a.zoomML)} ／ 地理院地図 ${f2(a.zoomGSI)}</dd>
      <dt>元データ</dt><dd>${sourceNote(a)}</dd>
      <div class="verdict-wrap" style="display:contents">${verdictHTML(a)}</div>`;
    return a;
  }

  // ---------- 地図上の重ね描き ----------
  const SRC = "fm-src";
  let overlayReady = false;
  let markers = [];
  const rectCoords = (b) => [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]];
  const feature = (b, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: rectCoords(b) } });

  function initOverlay() {
    if (overlayReady) return;
    map.addSource(SRC, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const kinds = [
      ["fm-win", "window", { "line-dasharray": [3, 2], "line-width": 1.2 }],
      ["fm-scene", "scene", { "line-width": 1.8 }],
      ["fm-crop", "crop", { "line-dasharray": [1.5, 1.5], "line-width": 1.5 }],
    ];
    for (const [id, kind, paint] of kinds) {
      map.addLayer({ id, type: "line", source: SRC, filter: ["==", ["get", "kind"], kind], paint: { "line-color": ["get", "color"], ...paint } });
    }
    overlayReady = true;
    refreshOverlay();
  }

  function refreshOverlay() {
    if (!overlayReady) return;
    markers.forEach((m) => m.remove());
    markers = [];
    const feats = [];
    const label = (b, text, color) => {
      const el = document.createElement("div");
      el.className = "fm-label";
      el.style.color = color;
      el.textContent = text;
      markers.push(new maplibregl.Marker({ element: el, anchor: "top-left" }).setLngLat([b[0], b[3]]).addTo(map));
    };
    if ($("s-win").checked) {
      for (const w of C.WINDOWS) { feats.push(feature(w.bbox, { kind: "window", color: w.color })); label(w.bbox, `窓 ${w.name}`, w.color); }
    }
    scenes.forEach((s, i) => {
      const a = analysisOf(s.bbox, s.art);
      if ($("s-scene").checked) { feats.push(feature(s.bbox, { kind: "scene", color: "#6fa8ff" })); label(s.bbox, `${i + 1} ${s.name}`, "#6fa8ff"); }
      if (a.crop && $("s-crop").checked) { feats.push(feature(a.crop.bbox, { kind: "crop", color: "#ff9a4a" })); }
    });
    map.getSource(SRC).setData({ type: "FeatureCollection", features: feats });
  }

  // ---------- 場面の一覧 ----------
  function renderScenes() {
    const ul = $("scenes");
    if (!scenes.length) { ul.innerHTML = '<li class="empty">まだない。枠を合わせて登録する。</li>'; return; }
    ul.innerHTML = scenes.map((s, i) => {
      const a = analysisOf(s.bbox, s.art);
      const badge = a.window ? `<span class="badge win">窓 ${a.window.name}</span>` : '<span class="badge crop">切り出し</span>';
      const sub = `${SIZES[s.art][2]} ${f1(a.widthKm)}×${f1(a.heightKm)}km ／ ${f1(a.mpp)}m/px ／ GSI z${f1(a.zoomGSI)}`;
      return `<li data-i="${i}"><span class="nm" title="この範囲に移動">${i + 1}. ${esc(s.name)}${badge}</span>
        <button type="button" data-act="go">移動</button><button type="button" data-act="del">削除</button>
        <span class="sub">${sub}</span></li>`;
    }).join("");
  }

  function goTo(s) {
    art = s.art; $("f-size").value = art;
    layoutFrame();
    const r = frameRect();
    map.fitBounds([[s.bbox[0], s.bbox[1]], [s.bbox[2], s.bbox[3]]], {
      padding: { left: r.left, right: window.innerWidth - r.right, top: r.top, bottom: window.innerHeight - r.bottom },
      duration: 900, essential: true, maxZoom: 17,
    });
  }

  $("scenes").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-i]");
    if (!li) return;
    const s = scenes[+li.dataset.i];
    const act = e.target.dataset.act;
    if (act === "del") { scenes.splice(+li.dataset.i, 1); refreshAll(); }
    else if (act === "go" || e.target.classList.contains("nm")) goTo(s);
  });

  $("f-add").addEventListener("click", () => {
    const name = $("f-name").value.trim() || `場面${scenes.length + 1}`;
    scenes.push({ name, art, bbox: currentBBox() });
    $("f-name").value = "";
    refreshAll();
  });

  // ---------- 入力欄 ----------
  $("f-size").addEventListener("change", (e) => { art = e.target.value; layoutFrame(); refreshAll(); });
  [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => {
    $(id).value = cfg[key];
    $(id).addEventListener("change", (e) => { const v = parseFloat(e.target.value); if (v > 0 || (key === "marginPct" && v === 0)) cfg[key] = v; refreshAll(); });
  });
  ["s-win", "s-scene", "s-crop"].forEach((id) => $(id).addEventListener("change", refreshOverlay));

  // ---------- 書き出し ----------
  function markdown() {
    const rows = scenes.map((s, i) => {
      const a = analysisOf(s.bbox, s.art);
      const [aw, ah] = SIZES[s.art];
      const crop = a.crop
        ? `${f4(a.crop.bbox[0])},${f4(a.crop.bbox[1])} – ${f4(a.crop.bbox[2])},${f4(a.crop.bbox[3])}（${f1(a.crop.widthKm)}×${f1(a.crop.heightKm)}km、簡略化${f4(a.crop.tolDeg)}°）`
        : "—";
      return `| ${i + 1} | ${s.name} | ${aw}×${ah} | ${f4(a.center[1])}, ${f4(a.center[0])} | ${f1(a.widthKm)}×${f1(a.heightKm)} | ${f1(a.mpp)} | ${f2(a.zoomML)} / ${f2(a.zoomGSI)} | ${a.window ? a.window.name : "（なし）"} | ${crop} | ${a.source} |`;
    });
    return [
      `<!-- 判定の目安：粗さの許容 ${cfg.acceptPx}px / 切り出しの誤差 ${cfg.cropTolPx}px / 余白 ${cfg.marginPct}% -->`,
      "| # | 場面 | 表示(px) | 中心(緯度, 経度) | 範囲(km) | m/px | 倍率 dark-map / 地理院 | 使う窓 | 切り出し範囲（西南 – 東北） | 元データ |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
    ].join("\n");
  }
  const bboxRound = (b) => b.map((v) => Math.round(v * 1e5) / 1e5);
  $("io-md").addEventListener("click", () => { $("io").value = markdown(); $("io").select(); });
  $("io-json").addEventListener("click", () => {
    $("io").value = JSON.stringify({ art, cfg, scenes: scenes.map((s) => ({ name: s.name, art: s.art, bbox: bboxRound(s.bbox) })) }, null, 1);
    $("io").select();
  });
  $("io-load").addEventListener("click", () => {
    try {
      const d = JSON.parse($("io").value);
      if (!Array.isArray(d.scenes)) throw new Error("scenes がない");
      scenes = d.scenes.filter((s) => s && Array.isArray(s.bbox) && s.bbox.length === 4 && SIZES[s.art]).map((s) => ({ name: String(s.name || "場面"), art: s.art, bbox: s.bbox.map(Number) }));
      if (d.cfg) Object.assign(cfg, d.cfg);
      [["p-accept", "acceptPx"], ["p-crop", "cropTolPx"], ["p-margin", "marginPct"]].forEach(([id, key]) => { $(id).value = cfg[key]; });
      refreshAll();
    } catch (err) { alert(`読み込めなかった：${err.message}`); }
  });
  $("io-clear").addEventListener("click", () => { if (confirm("登録した場面を全部消す？")) { scenes = []; refreshAll(); } });

  // ---------- 更新 ----------
  let queued = false;
  const onMove = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; renderReadout(); });
  };
  function refreshAll() { renderReadout(); renderScenes(); refreshOverlay(); save(); }

  load();
  $("f-size").value = art;
  layoutFrame();
  map.on("move", onMove);
  window.addEventListener("resize", () => { layoutFrame(); renderReadout(); });
  refreshAll();
  if (map.isStyleLoaded()) initOverlay(); else map.once("load", initOverlay);
  window.__frames = { scenes: () => scenes, analysisOf, currentBBox, markdown };
})();

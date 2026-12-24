(() => {
  const $ = (id) => document.getElementById(id);

  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  const BOUNDS = {
    japan: [[129.0, 31.0], [145.8, 44.0]],
    kanto: [[138.4, 34.8], [141.0, 37.0]],
    wards: [[139.55, 35.5], [139.95, 35.82]],
    center: [[139.68, 35.64], [139.82, 35.74]],
  };

  const map = new maplibregl.Map({
    container: "map",
    style: window.MAP_STYLE,
    bounds: BOUNDS.kanto,
    fitBoundsOptions: { padding: 24 },
    minZoom: 4,
    maxZoom: 17,
    hash: true,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: { compact: false },
  });
  window.darkMap = map; // frames.html（範囲モック）が使う
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");

  // 一部のタイルだけの失敗では通知を出さない
  let tileLoaded = false;
  map.on("sourcedata", (e) => {
    if (e.sourceId === "gsi" && e.tile) {
      tileLoaded = true;
      $("notice").hidden = true;
    }
  });
  map.on("error", (e) => {
    console.warn(e.error || e);
    if (tileLoaded) return;
    $("notice").hidden = false;
    $("notice").textContent = "地図タイルを読み込めませんでした。通信環境を確認して再読み込みしてください。";
  });

  // ---------- 移動 ----------
  document.querySelectorAll("[data-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      const narrow = window.innerWidth <= 640;
      map.fitBounds(BOUNDS[button.dataset.preset], {
        padding: narrow ? { top: 70, bottom: 30, left: 20, right: 20 } : { top: 40, bottom: 40, left: 280, right: 70 },
        duration: 1600,
        essential: true,
      });
    });
  });

  // ---------- 表示の切り替え ----------
  const labelLayer = document.createElement("div");
  labelLayer.className = "labels";
  map.getCanvasContainer().appendChild(labelLayer);
  $("t-labels").addEventListener("change", (e) => {
    labelLayer.classList.toggle("off", !e.target.checked);
    if (e.target.checked) updateLabels();
  });

  document.querySelectorAll("input[data-layers]").forEach((box) => {
    box.addEventListener("change", () => {
      box.dataset.layers.split(",").forEach((id) => {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", box.checked ? "visible" : "none");
      });
    });
  });

  // ---------- 地名 ----------
  // [名前, 経度, 緯度, 種類, 優先度, 出る倍率の下限, 上限]
  const ZOOM_FROM = { 1: 4.0, 2: 7.4, 3: 9.0, 4: 11.0 };
  const entries = [];
  const P = window.PLACES;
  P.cities.forEach(([name, lng, lat, tier]) => entries.push({ name, lng, lat, kind: `c${tier}`, priority: tier, from: ZOOM_FROM[tier], to: 99 }));
  P.wards.forEach(([name, lng, lat]) => entries.push({ name, lng, lat, kind: "ward", priority: 3.5, from: 10.0, to: 12.6 }));
  P.prefs.forEach(([name, lng, lat]) => entries.push({ name, lng, lat, kind: "pref", priority: 9, from: 5.4, to: 9.6 }));
  entries.sort((a, b) => a.priority - b.priority);

  entries.forEach((entry) => {
    const element = document.createElement("div");
    element.className = `lb ${entry.kind}`;
    element.textContent = entry.name;
    labelLayer.appendChild(element);
    entry.element = element;
    // 全角の文字幅から、重なり判定に使う箱の大きさを見積もる
    const size = { c1: 14, c2: 12.5, c3: 12, c4: 11, ward: 12, pref: 15 }[entry.kind];
    const spacing = { ward: 0.15, pref: 0.4 }[entry.kind] || 0;
    entry.width = [...entry.name].length * size * (1 + spacing) + (entry.kind[0] === "c" ? 14 : 4);
    entry.shown = false;
  });

  function updateLabels() {
    if (labelLayer.classList.contains("off")) return;
    const zoom = map.getZoom();
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const taken = [];
    for (const entry of entries) {
      let visible = zoom >= entry.from && zoom <= entry.to;
      let point;
      if (visible) {
        point = map.project([entry.lng, entry.lat]);
        visible = point.x > -80 && point.x < width + 80 && point.y > -20 && point.y < height + 20;
      }
      if (visible) {
        // 都府県名は文字の中心を地点に合わせる。ほかの地名と重なるときは、都府県名のほうを隠す
        const left = entry.kind === "pref" ? point.x - entry.width / 2 : point.x - 2;
        const box = { left, right: left + entry.width, top: point.y - 9, bottom: point.y + 9 };
        const overlaps = taken.some((t) => box.left < t.right && box.right > t.left && box.top < t.bottom && box.bottom > t.top);
        if (overlaps) visible = false;
        else if (entry.kind !== "pref") taken.push(box);
        if (visible) entry.element.style.transform = `translate(${Math.round(left)}px, ${Math.round(box.top)}px)`;
      }
      if (visible !== entry.shown) {
        entry.element.style.display = visible ? "block" : "none";
        entry.shown = visible;
      }
    }
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; updateLabels(); });
  };
  map.on("render", schedule);

  // ---------- 状態表示 ----------
  const fixed = (n, d) => n.toFixed(d);
  const showCenter = () => {
    const c = map.getCenter();
    $("st-center").textContent = `中心 ${fixed(c.lat, 4)}, ${fixed(c.lng, 4)}　倍率 ${fixed(map.getZoom(), 2)}`;
  };
  map.on("move", showCenter);
  map.on("mousemove", (e) => { $("st-cursor").textContent = `カーソル ${fixed(e.lngLat.lat, 4)}, ${fixed(e.lngLat.lng, 4)}`; });
  map.on("mouseout", () => { $("st-cursor").textContent = ""; });
  showCenter();

  // 狭い画面ではパネルを閉じて始める
  if (window.innerWidth <= 640) $("panel").open = false;
})();

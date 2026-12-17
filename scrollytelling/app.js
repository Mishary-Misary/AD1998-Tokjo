(function () {
  "use strict";

  const STORY = window.STORY;
  const steps = STORY.chapters;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const debug = new URLSearchParams(location.search).has("debug");

  // ---------- 本文と章ナビ ----------
  const formatTime = (minutes) => {
    const date = new Date(Date.UTC(2017, 11, 17) + Math.round(minutes) * 60000);
    const pad = (n) => String(n).padStart(2, "0");
    const weekday = "日月火水木金土"[date.getUTCDay()];
    return `12/${pad(date.getUTCDate())}(${weekday}) ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  };

  const basisChip = (key) => {
    const source = STORY.sources[key];
    return source.url
      ? `<a href="${source.url}" target="_blank" rel="noopener" title="${source.title}">${source.label}</a>`
      : `<span class="${key}">${source.label}</span>`;
  };

  const sections = steps.map((step) => {
    const section = document.createElement("section");
    section.className = "step";
    section.innerHTML = `
      <article class="card">
        <div class="time">${step.label || formatTime(step.time)}</div>
        <h2>${step.title}</h2>
        <p>${step.body}</p>
        <div class="basis">${step.basis.map(basisChip).join("")}</div>
        ${step.hint ? `<p class="hint">${step.hint}</p>` : ""}
      </article>`;
    $("story").appendChild(section);
    return section;
  });

  $("credits").innerHTML = `
    <strong>原作・出典</strong><br>
    ${Object.values(STORY.sources).filter((s) => s.url)
      .map((s) => `<a href="${s.url}" target="_blank" rel="noopener">${s.title}</a>（${s.author}）`).join("<br>")}
    <br>本ページは上記を基にした二次創作で、
    <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 3.0</a> の下で公開します。`;

  const navButtons = sections.map((section, i) => {
    const button = document.createElement("button");
    button.title = steps[i].title;
    button.setAttribute("aria-label", steps[i].title);
    button.addEventListener("click", () => section.scrollIntoView({ behavior: "smooth", block: "center" }));
    $("dots").appendChild(button);
    return button;
  });

  const features = window.MODEL.buildPoints(STORY);
  const times = features.map((f) => f.properties.t).sort((a, b) => a - b);

  // ---------- 地図 ----------
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  const map = new maplibregl.Map({
    container: "map",
    style: window.MAP_STYLE,
    center: [139.75, 35.68],
    zoom: 11,
    interactive: false,
    attributionControl: { compact: false },
  });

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

  function addMarker(className, name, lng, lat) {
    const element = document.createElement("div");
    element.className = className;
    const label = document.createElement("span");
    label.textContent = name;
    element.appendChild(label);
    new maplibregl.Marker({ element }).setLngLat([lng, lat]).addTo(map);
    return element;
  }

  const labels = STORY.places.map(([name, lng, lat, type]) => ({
    element: addMarker(`place ${type} hidden`, name, lng, lat), type,
  }));
  // 4番目の値に "left" を指定すると、ラベルを点の左側に出す
  const nodeMarkers = STORY.nodes.map(([name, lng, lat, side = ""]) =>
    addMarker(`node hidden ${side}`, name, lng, lat));
  const eventMarkers = steps.map((step) =>
    (step.events || []).map(([name, lng, lat, side = ""]) => addMarker(`event hidden ${side}`, name, lng, lat)));
  const labelZoomRange = { pref: [0, 10.3], city: [8.6, 12.6], local: [11, 24] };

  function updateLabels() {
    const zoom = map.getZoom();
    labels.forEach(({ element, type }) => {
      const [min, max] = labelZoomRange[type];
      element.classList.toggle("hidden", zoom < min || zoom >= max);
    });
  }

  // ---------- カメラ ----------
  // 章ごとの範囲を、現在の画面サイズに合わせた中心とズームに変換する
  let cameras = [];
  function computeCameras() {
    const cardSpace = document.querySelector(".card").getBoundingClientRect().right + 40;
    const padding = { top: 60, bottom: 60, left: cardSpace, right: 260 };
    cameras = steps.map(({ bounds: [w, s, e, n] }) => {
      const camera = map.cameraForBounds([[w, s], [e, n]], { padding });
      const center = maplibregl.MercatorCoordinate.fromLngLat(camera.center);
      return { x: center.x, y: center.y, width: map.getContainer().clientWidth / (512 * 2 ** camera.zoom) };
    });
  }

  // van Wijk & Nuij の smooth zoom: 引く → 移動する → 寄る を一つの曲線で表す
  function interpolateCamera(a, b, t, rho = 1.5) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d2 = dx * dx + dy * dy;
    const d1 = Math.sqrt(d2);
    if (d1 < 1e-9) {
      return { x: a.x, y: a.y, width: a.width * Math.pow(b.width / a.width, t) };
    }
    const rho2 = rho * rho;
    const rho4 = rho2 * rho2;
    const b0 = (b.width ** 2 - a.width ** 2 + rho4 * d2) / (2 * a.width * rho2 * d1);
    const b1 = (b.width ** 2 - a.width ** 2 - rho4 * d2) / (2 * b.width * rho2 * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
    const s = t * ((r1 - r0) / rho);
    const u = (a.width / (rho2 * d1)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
    return { x: a.x + u * dx, y: a.y + u * dy, width: (a.width * Math.cosh(r0)) / Math.cosh(rho * s + r0) };
  }

  // 移動距離が画面幅に対して大きいほど、途中でさらに引いて「引く→移動→寄る」を強調する
  const EXTRA_ZOOM_OUT = 1.2;

  function moveCamera(progress) {
    const i = Math.min(Math.floor(progress), steps.length - 2);
    const a = cameras[i];
    const b = cameras[i + 1];
    const t = progress - i;
    const camera = interpolateCamera(a, b, t);
    const travel = Math.min(1, Math.hypot(b.x - a.x, b.y - a.y) / Math.max(a.width, b.width));
    camera.width *= 2 ** (EXTRA_ZOOM_OUT * travel * Math.sin(Math.PI * t));
    const center = new maplibregl.MercatorCoordinate(camera.x, camera.y).toLngLat();
    const zoom = Math.log2(map.getContainer().clientWidth / (512 * camera.width));
    map.jumpTo({ center, zoom });
  }

  // ---------- スクロール ----------
  let centers = [];
  function measure() {
    centers = sections.map((s) => s.offsetTop + s.offsetHeight / 2);
  }

  // 章の前後では静止し、章と章の間だけ移動する
  function scrollProgress() {
    const y = window.scrollY + window.innerHeight / 2;
    if (y <= centers[0]) return 0;
    for (let i = 0; i < centers.length - 1; i++) {
      if (y < centers[i + 1]) {
        const raw = (y - centers[i]) / (centers[i + 1] - centers[i]);
        return i + smooth(clamp((raw - 0.15) / 0.7, 0, 1));
      }
    }
    return centers.length - 1;
  }

  // ---------- 描画 ----------
  let current = 0;
  let shownCount = -1;
  let activeStep = -1;
  let dirty = true;

  const collection = (list) => ({ type: "FeatureCollection", features: list });
  const lineFeature = (coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } });
  const polygonFeature = (ring) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } });

  function countUntil(time) {
    let low = 0;
    let high = times.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (times[mid] <= time) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  let meltRadius = -1;

  function updateEvents(time, progress) {
    const count = countUntil(time);
    if (count !== shownCount) {
      shownCount = count;
      const visible = ["<=", ["get", "t"], time];
      map.setFilter("collapse-heat", visible);
      map.setFilter("collapse-dot", visible);
      $("hud-count").textContent = count.toLocaleString("ja-JP");
    }

    const i = Math.max(0, Math.ceil(progress) - 1);
    const span = Math.max(12, (steps[Math.min(i + 1, steps.length - 1)].time - steps[i].time) * 0.3);
    map.setFilter("collapse-pulse",
      ["all", ["get", "pulse"], ["<=", ["get", "t"], time], [">", ["get", "t"], time - span]]);

    const radius = window.MODEL.interpolate(STORY.model.melt, time);
    if (Math.abs(radius - meltRadius) > 0.05) {
      meltRadius = radius;
      map.getSource("melt").setData(collection(
        radius > 0 ? [polygonFeature(window.MODEL.blob(STORY.model.center, radius))] : []));
    }
  }

  function setStep(index) {
    const step = steps[index];
    activeStep = index;
    $("hud-area").textContent = step.area;
    $("hud-status").textContent = step.status;
    $("zone-legend").hidden = !step.zones;
    sections.forEach((s, n) => s.classList.toggle("active", n === index));
    navButtons.forEach((b, n) => b.classList.toggle("active", n === index));
    eventMarkers.forEach((list, n) => list.forEach((e) => e.classList.toggle("hidden", n !== index)));
    nodeMarkers.forEach((e) => e.classList.toggle("hidden", !step.nodes));

    const visibility = step.zones ? "visible" : "none";
    ["zone-inner", "zone-circle", "zone-circle-line", "zone-outer"].forEach((id) =>
      map.setLayoutProperty(id, "visibility", visibility));
    map.setPaintProperty("collapse-heat", "heatmap-opacity", step.zones ? 0.25 : heatOpacity);
    map.setPaintProperty("collapse-dot", "circle-opacity", step.zones ? 0.25 : 0.9);
    if (!step.wave) map.getSource("wave").setData(collection([]));
  }

  function render(progress) {
    moveCamera(progress);
    updateLabels();

    const i = Math.min(Math.floor(progress), steps.length - 2);
    const t = progress - i;
    const time = steps[i].time + (steps[i + 1].time - steps[i].time) * t;
    updateEvents(time, progress);

    const step = Math.round(progress);
    if (step !== activeStep) setStep(step);
    $("hud-time").textContent = steps[step].label || formatTime(Math.min(time, STORY.model.end));

    if (debug) {
      const c = map.getCenter();
      $("debug").hidden = false;
      $("debug").textContent = `progress ${progress.toFixed(3)}\nzoom ${map.getZoom().toFixed(2)}\ncenter ${c.lng.toFixed(4)}, ${c.lat.toFixed(4)}`;
    }
  }

  let previous = 0;

  function frame(now) {
    const elapsed = previous ? Math.min(now - previous, 250) : 16.7;
    previous = now;
    const target = scrollProgress();
    if (dirty || Math.abs(target - current) > 0.0005) {
      // ホイールの段階的な入力をならす
      current = Math.abs(target - current) < 0.002 ? target : current + (target - current) * (1 - Math.pow(0.86, elapsed / 16.7));
      render(current);
      dirty = false;
    }
    const phase = (now % 1400) / 1400;
    map.setPaintProperty("collapse-pulse", "circle-radius", 4 + 14 * phase);
    map.setPaintProperty("collapse-pulse", "circle-stroke-opacity", 0.8 * (1 - phase));

    // 区部から波状に広がるパルス
    if (steps[activeStep] && steps[activeStep].wave) {
      const waves = [0, 0.5].map((shift) => {
        const p = (now / 3600 + shift) % 1;
        return lineFeature(window.MODEL.blob(STORY.model.center, 2 + 120 * p, 0.04, 1));
      });
      map.getSource("wave").setData(collection(waves));
    }
    requestAnimationFrame(frame);
  }

  const heatOpacity = ["interpolate", ["linear"], ["zoom"], 7, 0.85, 11, 0.6, 14, 0.25];

  function addLayers() {
    const { circle, outer } = STORY.zones;
    map.addSource("collapse", { type: "geojson", data: collection(features) });
    map.addSource("melt", { type: "geojson", data: collection([]) });
    map.addSource("wave", { type: "geojson", data: collection([]) });
    map.addSource("zone-inner", { type: "geojson", data: polygonFeature(circle) });
    map.addSource("zone-circle", { type: "geojson", data: lineFeature(circle) });
    map.addSource("zone-outer", { type: "geojson", data: lineFeature(outer) });

    const hidden = { visibility: "none" };
    map.addLayer({ id: "zone-inner", type: "fill", source: "zone-inner", layout: hidden,
      paint: { "fill-color": "#965ac8", "fill-opacity": 0.22 } });
    map.addLayer({ id: "melt-fill", type: "fill", source: "melt",
      paint: { "fill-color": "#be286e", "fill-opacity": 0.28 } });
    map.addLayer({ id: "melt-edge", type: "line", source: "melt",
      paint: { "line-color": "#ff5aa0", "line-width": 6, "line-blur": 6, "line-opacity": 0.8 } });
    map.addLayer({ id: "collapse-heat", type: "heatmap", source: "collapse",
      paint: {
        "heatmap-weight": ["match", ["get", "m"], 3, 1, 2, 0.6, 0.35],
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 7, 9, 10, 22, 13, 50],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 7, 0.12, 10, 0.3, 13, 0.7],
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"],
          0, "rgba(0,0,0,0)", 0.15, "rgba(90,30,120,0.45)", 0.45, "rgba(190,40,100,0.65)",
          0.75, "rgba(235,55,70,0.75)", 1, "rgba(255,105,80,0.8)"],
        "heatmap-opacity": heatOpacity,
      } });
    map.addLayer({ id: "zone-circle", type: "line", source: "zone-circle",
      layout: { ...hidden, "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#e8c468", "line-opacity": 0.3,
        "line-width": ["interpolate", ["exponential", 2], ["zoom"], 7, 9, 11, 90] } });
    map.addLayer({ id: "zone-circle-line", type: "line", source: "zone-circle", layout: hidden,
      paint: { "line-color": "#e8c468", "line-width": 2 } });
    map.addLayer({ id: "zone-outer", type: "line", source: "zone-outer", layout: hidden,
      paint: { "line-color": "#6fa8ff", "line-width": 2.5, "line-dasharray": [3, 2] } });
    map.addLayer({ id: "wave", type: "line", source: "wave",
      paint: { "line-color": "#d9b3ff", "line-width": 3, "line-blur": 2, "line-opacity": 0.7 } });
    map.addLayer({ id: "collapse-pulse", type: "circle", source: "collapse",
      paint: { "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ff3b4e", "circle-stroke-width": 1.2 } });
    map.addLayer({ id: "collapse-dot", type: "circle", source: "collapse",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"],
          7, ["match", ["get", "m"], 3, 1.6, 2, 1.2, 0.8],
          10, ["match", ["get", "m"], 3, 3, 2, 2.2, 1.6],
          14, ["match", ["get", "m"], 3, 9, 2, 6, 4]],
        "circle-color": ["match", ["get", "m"], 3, "#ff3b4e", 2, "#ff6d52", "#ffa468"],
        "circle-opacity": 0.9,
      } });
  }

  map.once("style.load", () => {
    addLayers();
    const relayout = () => {
      map.resize();
      measure();
      computeCameras();
      dirty = true;
    };
    window.addEventListener("resize", relayout);
    relayout();
    current = scrollProgress();
    requestAnimationFrame(frame);
  });
})();

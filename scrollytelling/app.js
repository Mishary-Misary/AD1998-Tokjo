(function () {
  "use strict";

  const { steps, places } = window.STORY;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const debug = new URLSearchParams(location.search).has("debug");

  // ---------- 本文と章ナビ ----------
  const formatTime = (minutes) => {
    const m = Math.round(minutes);
    return `T+${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };

  const sections = steps.map((step) => {
    const section = document.createElement("section");
    section.className = "step";
    section.innerHTML = `
      <article class="card">
        <div class="time">${formatTime(step.minutes)}（仮）</div>
        <h2>${step.title}</h2>
        <p>${step.body}</p>
        ${step.hint ? `<p class="hint">${step.hint}</p>` : ""}
      </article>`;
    $("story").appendChild(section);
    return section;
  });

  const navButtons = sections.map((section, i) => {
    const button = document.createElement("button");
    button.title = steps[i].title;
    button.setAttribute("aria-label", steps[i].title);
    button.addEventListener("click", () => section.scrollIntoView({ behavior: "smooth", block: "center" }));
    $("dots").appendChild(button);
    return button;
  });

  // ---------- 事象データ ----------
  // 再読込しても同じ配置になるよう、種を固定した乱数を使う
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const random = mulberry32(1998);

  // at: その事象が現れる進行度。章 i の事象は、章 i に到着する直前から順に現れる
  const feature = (lng, lat, at, kind, radiusKm, pulse) => {
    const metersPerPixelZ0 = (40075016.7 * Math.cos((lat * Math.PI) / 180)) / 512;
    return {
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { at, kind, pulse, r0: radiusKm ? (radiusKm * 1000) / metersPerPixelZ0 : 0 },
    };
  };

  const features = [];
  steps.forEach((step, i) => {
    (step.events || []).forEach(([lng, lat], n) => {
      features.push(feature(lng, lat, i - 0.4 + (0.25 * n) / step.events.length, "key", 1.6, true));
    });
    (step.scatter || []).forEach(([lng, lat, count, radiusKm]) => {
      for (let n = 0; n < count; n++) {
        const r = radiusKm * Math.pow(random(), 0.75);
        const angle = random() * Math.PI * 2;
        const dLat = (r * Math.sin(angle)) / 111;
        const dLng = (r * Math.cos(angle)) / (111 * Math.cos((lat * Math.PI) / 180));
        features.push(feature(lng + dLng, lat + dLat, i - 0.35 + 0.34 * random(), "minor", 0, n % 6 === 0));
      }
    });
  });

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

  const labels = places.map(([name, lng, lat, type]) => {
    const element = document.createElement("div");
    element.className = `place ${type} hidden`;
    element.textContent = name;
    new maplibregl.Marker({ element }).setLngLat([lng, lat]).addTo(map);
    return { element, type };
  });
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

  function updateEvents(progress) {
    const count = features.filter((f) => f.properties.at <= progress).length;
    if (count !== shownCount) {
      shownCount = count;
      const visible = ["<=", ["get", "at"], progress];
      map.setFilter("event-halo", ["all", visible, ["==", ["get", "kind"], "key"]]);
      map.setFilter("event-dot", visible);
      $("hud-count").textContent = count;
    }
    map.setFilter("event-pulse",
      ["all", ["get", "pulse"], ["<=", ["get", "at"], progress], [">", ["get", "at"], progress - 0.45]]);
  }

  function render(progress) {
    moveCamera(progress);
    updateLabels();
    updateEvents(progress);

    const i = Math.min(Math.floor(progress), steps.length - 2);
    const t = progress - i;
    $("hud-time").textContent = formatTime(steps[i].minutes + (steps[i + 1].minutes - steps[i].minutes) * t);

    const step = Math.round(progress);
    if (step !== activeStep) {
      activeStep = step;
      $("hud-area").textContent = steps[step].area;
      sections.forEach((s, n) => s.classList.toggle("active", n === step));
      navButtons.forEach((b, n) => b.classList.toggle("active", n === step));
    }

    if (debug) {
      const c = map.getCenter();
      $("debug").hidden = false;
      $("debug").textContent = `progress ${progress.toFixed(3)}\nzoom ${map.getZoom().toFixed(2)}\ncenter ${c.lng.toFixed(4)}, ${c.lat.toFixed(4)}`;
    }
  }

  function frame(time) {
    const target = scrollProgress();
    if (dirty || Math.abs(target - current) > 0.0005) {
      // ホイールの段階的な入力をならす
      current = Math.abs(target - current) < 0.002 ? target : current + (target - current) * 0.14;
      render(current);
      dirty = false;
    }
    const phase = (time % 1400) / 1400;
    map.setPaintProperty("event-pulse", "circle-radius", 5 + 18 * phase);
    map.setPaintProperty("event-pulse", "circle-stroke-opacity", 0.8 * (1 - phase));
    requestAnimationFrame(frame);
  }

  map.once("style.load", () => {
    map.addSource("events", { type: "geojson", data: { type: "FeatureCollection", features } });
    const isKey = ["==", ["get", "kind"], "key"];

    map.addLayer({
      id: "event-halo", type: "circle", source: "events",
      paint: {
        "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 0, ["get", "r0"], 20, ["*", ["get", "r0"], 1048576]],
        "circle-color": "#ff3b4e",
        "circle-opacity": 0.22,
        "circle-blur": 0.7,
      },
    });
    map.addLayer({
      id: "event-pulse", type: "circle", source: "events",
      paint: { "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ff3b4e", "circle-stroke-width": 1.2 },
    });
    map.addLayer({
      id: "event-dot", type: "circle", source: "events",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"],
          8, ["case", isKey, 4, 2],
          13, ["case", isKey, 8, 4]],
        "circle-color": ["case", isKey, "#ff3b4e", "#ff9a62"],
        "circle-stroke-color": "#0b0f14",
        "circle-stroke-width": 1,
      },
    });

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

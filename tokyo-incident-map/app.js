(function () {
  "use strict";

  const STORY = window.STORY;
  const steps = STORY.chapters;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const query = new URLSearchParams(location.search);
  const debug = query.has("debug");
  // 描画が重い場合は ?density=0.3 などで事象数を減らせる
  const density = clamp(Number(query.get("density")) || 1, 0.02, 2);

  // ---------- 本文と章ナビ ----------
  const formatTime = (minutes) => {
    const date = new Date(Date.UTC(2017, 11, 17) + Math.round(minutes) * 60000);
    const pad = (n) => String(n).padStart(2, "0");
    const weekday = "日月火水木金土"[date.getUTCDay()];
    return `12/${pad(date.getUTCDate())}(${weekday}) ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  };

  // 出典は図の直下の注記として、1行にまとめる
  const basisNote = (keys) => {
    const refs = keys.map((key) => {
      const source = STORY.sources[key];
      return source.url
        ? `<a href="${source.url}" target="_blank" rel="noopener" title="${source.title}">${source.label}</a>`
        : source.label;
    });
    return `<p class="note">根拠：${refs.join("・")}${keys.includes("draft") ? "（仮案を含む）" : ""}</p>`;
  };

  const sections = steps.map((step) => {
    const section = document.createElement("section");
    section.className = "step" + (step.hero ? " hero-step" : "");
    section.innerHTML = step.hero ? `
      <div class="hero">
        <p class="eyebrow">SCP「1998年」カノン　二次創作</p>
        <h1>${step.title}</h1>
        <p class="sub">${step.sub}</p>
        <p class="lead">${step.body}</p>
        <p class="meta">時刻・件数・地名の多くは作者の仮案。事象の数は模式値です。</p>
        <p class="hint">${step.hint}</p>
      </div>` : `
      <article class="card">
        <p class="kicker"><span class="part">${step.part || ""}</span><span class="time">${step.label || formatTime(step.time)}</span></p>
        <h2>${step.title}</h2>
        ${step.headline ? `<blockquote class="headline">${step.headline}</blockquote>` : ""}
        <p class="body">${step.body}</p>
        ${basisNote(step.basis)}
      </article>`;
    $("story").appendChild(section);
    return section;
  });

  $("credits").innerHTML = `
    <div class="credits-inner">
      <h3>この作品について</h3>
      <ul>
        <li>SCP財団Wiki 日本語版の「1998年」カノンに基づく二次創作で、すべてフィクションです。</li>
        <li>時刻、件数、地名、拠点の位置の多くは作者の仮案です。崩壊事象の数は見せ方のための模式値で、設定上の実数ではありません。</li>
        <li>圏央道と余災域の外周は手入力の概略線です。地図は現在のもので、作中世界のインフラとは異なります。</li>
      </ul>
      <h3>原作・出典</h3>
      <ul>
        ${Object.values(STORY.sources).filter((s) => s.url)
          .map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a>（${s.author}）</li>`).join("")}
      </ul>
      <h3>地図・地形データ</h3>
      <ul>
        <li>背景地図：国土地理院最適化ベクトルタイル（試験公開）を加工して作成</li>
        <li>海岸線：地球地図日本（国土地理院）、起伏：NOAA ETOPO1</li>
      </ul>
      <p class="small" style="margin-top:24px">本ページは上記を基にした二次創作で、
        <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 3.0</a> の下で公開します。</p>
    </div>`;

  const navButtons = sections.map((section, i) => {
    const button = document.createElement("button");
    button.title = steps[i].title;
    button.setAttribute("aria-label", steps[i].title);
    button.addEventListener("click", () => section.scrollIntoView({ behavior: "smooth", block: "center" }));
    $("dots").appendChild(button);
    return button;
  });

  // 埋め込み版の本文フレーム（../tokyo-incident-map-embed/story.html）は、本文だけを作る
  if (window.EMBED_STORY_ONLY) return;

  const events = window.MODEL.buildEvents(STORY, density);
  const pointsLayer = window.PointsLayer.create(events, STORY.model.center, window.MODEL.projection(STORY.model.center));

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

  let activeStep = -1;
  const labels = STORY.places.map(([name, lng, lat, type]) => ({
    element: addMarker(`place ${type} hidden`, name, lng, lat), type,
  }));
  // 4番目の値に "left" を指定すると、ラベルを点の左側に出す
  const nodeMarkers = STORY.nodes.map(([name, lng, lat, side = ""]) =>
    addMarker(`node hidden ${side}`, name, lng, lat));
  const eventMarkers = steps.map((step) =>
    (step.events || []).map(([name, lng, lat, side = ""]) => addMarker(`event hidden ${side}`, name, lng, lat)));
  const siteMarkers = {};
  const makeSites = (type, list) => {
    siteMarkers[type] = list.map(([name, lng, lat, side = ""]) =>
      addMarker(`site ${type} hidden ${side}`, name, lng, lat));
  };
  makeSites("capital", STORY.sites.capital.list);
  ["corp", "auto", "local"].forEach((type) => makeSites(type, STORY.sites[type]));
  makeSites("rim", STORY.model.rim.map(([name, lng, lat]) => [name, lng, lat]));
  const majorMarkers = STORY.model.major.map(([name, lng, lat]) =>
    addMarker("major hidden", `単発災害｜${name}`, lng, lat));
  const rubbleMarkers = [...STORY.rubble.list, [STORY.rubble.bay.name, ...STORY.rubble.bay.center]]
    .map(([name, lng, lat]) => addMarker("rubble hidden left", name, lng, lat));
  const labelZoomRange = { pref: [0, 10.3], city: [8.6, 12.6], local: [11, 24] };

  function updateLabels() {
    const zoom = map.getZoom();
    // 広域表示では、混み合う自治区と瓦礫の山の名前を隠す
    map.getContainer().classList.toggle("wide", zoom < 9.3);
    labels.forEach(({ element, type }) => {
      const [min, max] = labelZoomRange[type];
      // 拠点を表示する章では、重なる市名を隠す
      const crowded = type === "city" && steps[activeStep] && steps[activeStep].sites;
      // 新都心のラベルと重なる市名も隠す
      const capital = element.textContent === "前橋" && steps[activeStep]
        && steps[activeStep].time >= STORY.sites.capital.since;
      element.classList.toggle("hidden", crowded || capital || zoom < min || zoom >= max);
    });
  }

  // ---------- カメラ ----------
  // 章ごとの範囲を、現在の画面サイズに合わせた中心とズームに変換する
  let cameras = [];
  const phone = window.matchMedia("(max-width: 760px)");
  function computeCameras() {
    const container = map.getContainer();
    cameras = steps.map(({ bounds: [w, s, e, n] }, i) => {
      // 本文の置かれていない側に地図を収める。PCは右側、スマホは上側
      const block = sections[i].firstElementChild;
      const padding = phone.matches
        ? { top: 92, bottom: Math.min(block.offsetHeight + 36, container.clientHeight * 0.62), left: 14, right: 14 }
        : { top: 60, bottom: 60, left: block.offsetLeft + block.offsetWidth + 40, right: 280 };
      const camera = map.cameraForBounds([[w, s], [e, n]], { padding });
      const center = maplibregl.MercatorCoordinate.fromLngLat(camera.center);
      return { x: center.x, y: center.y, width: container.clientWidth / (512 * 2 ** camera.zoom) };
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
  const ease = (i, raw) => i + smooth(clamp((raw - 0.15) / 0.7, 0, 1));

  function scrollProgress() {
    // 埋め込み版の地図フレームは、本文フレームから届く章番号（小数）を使う
    if (window.externalProgress !== undefined) {
      const p = clamp(window.externalProgress, 0, centers.length - 1);
      const i = Math.min(Math.floor(p), centers.length - 2);
      return ease(i, p - i);
    }
    const y = window.scrollY + window.innerHeight / 2;
    if (y <= centers[0]) return 0;
    for (let i = 0; i < centers.length - 1; i++) {
      if (y < centers[i + 1]) return ease(i, (y - centers[i]) / (centers[i + 1] - centers[i]));
    }
    return centers.length - 1;
  }

  // ---------- 描画 ----------
  let current = 0;
  let shownCount = -1;
  let dirty = true;

  const collection = (list) => ({ type: "FeatureCollection", features: list });
  const lineFeature = (coordinates) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } });
  const polygonFeature = (ring) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } });

  const HOURLY_UNTIL = 60 * 24 * 7; // 2017/12/24
  const DAILY_UNTIL = STORY.model.thinAfter;
  const rounded = (n) => {
    if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1);
    return (Math.round(n / unit) * unit).toLocaleString("ja-JP");
  };

  // 直近の発生頻度。時期に応じて 1時間・1日・1か月あたりに切り替える
  function rateText(time) {
    const [span, unit] = time < HOURLY_UNTIL ? [60, "時"]
      : time < DAILY_UNTIL ? [1440, "日"] : [43200, "月"];
    const n = window.MODEL.countAt(STORY, time) - window.MODEL.countAt(STORY, time - span);
    return n > 0 ? `約${rounded(n)}件/${unit}` : "—";
  }

  let meltKey = "";
  let rubbleShown = false;

  function updateEvents(time, progress) {
    const rubble = time >= STORY.rubble.since;
    if (rubble !== rubbleShown) {
      rubbleShown = rubble;
      ["rubble-fill", "rubble-line", "bay-fill", "bay-line"].forEach((id) =>
        map.setLayoutProperty(id, "visibility", rubble ? "visible" : "none"));
    }

    const count = window.MODEL.countAt(STORY, time);
    if (count !== shownCount) {
      shownCount = count;
      $("hud-count").textContent = count.toLocaleString("ja-JP");
      $("hud-rate").textContent = rateText(time);
    }

    // 直近に起きた事象を明るくする幅。章の時間間隔に合わせる
    const i = clamp(Math.ceil(progress) - 1, 0, steps.length - 2);
    pointsLayer.state.time = time;
    pointsLayer.state.window = clamp((steps[i + 1].time - steps[i].time) * 0.06, 3, 60 * 24 * 10);

    const shape = window.MODEL.meltShape(STORY, time);
    const key = `${shape.radius.toFixed(1)}/${shape.weight.toFixed(2)}/${shape.scale.toFixed(2)}/${shape.bulge.toFixed(2)}`;
    if (key !== meltKey) {
      meltKey = key;
      map.getSource("melt").setData(collection(
        shape.radius > 0.05 ? [polygonFeature(window.MODEL.meltRing(STORY, shape))] : []));
    }
  }

  function setStep(index) {
    const step = steps[index];
    activeStep = index;
    $("hud-area").textContent = step.area;
    $("hud-status").textContent = step.status;
    $("hud-part").textContent = step.part || "";
    $("zone-legend").hidden = step.zones !== "full";
    $("site-legend").hidden = !step.sites;
    $("legend-rim").hidden = !(step.rim || (step.sites && step.sites.includes("rim")));
    sections.forEach((s, n) => s.classList.toggle("active", n === index));
    navButtons.forEach((b, n) => b.classList.toggle("active", n === index));
    eventMarkers.forEach((list, n) => list.forEach((e) => e.classList.toggle("hidden", n !== index)));
    nodeMarkers.forEach((e) => e.classList.toggle("hidden", !step.nodes));
    Object.entries(siteMarkers).forEach(([type, list]) => {
      const show = type === "capital"
        ? step.time >= STORY.sites.capital.since
        : Boolean((step.sites && step.sites.includes(type)) || (type === "rim" && step.rim));
      list.forEach((e) => e.classList.toggle("hidden", !show));
    });

    const show = (ids, visible) => ids.forEach((id) =>
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none"));
    show(["zone-inner", "zone-circle", "zone-outer"], step.zones === "full");
    show(["zone-circle-line"], Boolean(step.zones));
    show(["slums"], Boolean(step.sites && step.sites.includes("corp")));

    pointsLayer.state.old = step.quiet ? 0.1 : step.zones === "full" ? 0.18 : 1;
    pointsLayer.state.live = step.live ? 1 : 0;
    pointsLayer.state.quiet = step.quiet ? 1 : 0;
    if (!step.wave) map.getSource("wave").setData(collection([]));
    $("legend-anomaly").hidden = !step.anomaly;
    majorMarkers.forEach((e) => e.classList.toggle("hidden", !step.major));
    rubbleMarkers.forEach((e) => e.classList.toggle("hidden", !step.rubble));
    updateLabels();
  }

  function render(progress) {
    moveCamera(progress);

    const i = Math.min(Math.floor(progress), steps.length - 2);
    const t = progress - i;
    const time = steps[i].time + (steps[i + 1].time - steps[i].time) * t;
    updateEvents(time, progress);
    $("progress").firstElementChild.style.transform = `scaleX(${progress / (steps.length - 1)})`;

    const step = Math.round(progress);
    if (step !== activeStep) setStep(step);
    else updateLabels();
    $("hud-time").textContent = steps[step].label || formatTime(time);

    if (debug) {
      const c = map.getCenter();
      $("debug").hidden = false;
      $("debug").textContent = `progress ${progress.toFixed(3)}\nzoom ${map.getZoom().toFixed(2)}\ncenter ${c.lng.toFixed(4)}, ${c.lat.toFixed(4)}`;
    }
  }

  let previous = 0;
  let odd = false;

  function frame(now) {
    const elapsed = previous ? Math.min(now - previous, 250) : 16.7;
    previous = now;
    const target = scrollProgress();
    odd = !odd;
    if (dirty || Math.abs(target - current) > 0.0005) {
      // ホイールの段階的な入力をならす
      current = Math.abs(target - current) < 0.002 ? target : current + (target - current) * (1 - Math.pow(0.86, elapsed / 16.7));
      render(current);
      dirty = false;
    } else if (odd) {
      // 静止中は点のまたたきだけなので、半分の頻度で再描画する
      map.triggerRepaint();
    }

    // 区部から波状に広がるパルス
    if (steps[activeStep] && steps[activeStep].wave) {
      const waves = [0, 0.5].map((shift) => {
        const p = (now / 3600 + shift) % 1;
        return lineFeature(window.MODEL.ring(STORY.model.center, () => 2 + 120 * p, 0.04));
      });
      map.getSource("wave").setData(collection(waves));
    }
    requestAnimationFrame(frame);
  }

  // 圏央道に沿ったスラム群（位置は模式）
  function slumFeatures() {
    const random = window.MODEL.mulberry32(36);
    const { circle } = STORY.zones;
    const list = [];
    for (let i = 0; i < circle.length - 1; i++) {
      for (let n = 0; n < 7; n++) {
        const t = random();
        const lng = circle[i][0] + (circle[i + 1][0] - circle[i][0]) * t + (random() - 0.5) * 0.07;
        const lat = circle[i][1] + (circle[i + 1][1] - circle[i][1]) * t + (random() - 0.5) * 0.06;
        list.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lng, lat] } });
      }
    }
    return list;
  }

  // 瓦礫の山は、入れ子の輪郭線で小さな山のように描く
  function rubbleFeatures() {
    return STORY.rubble.list.flatMap(([, lng, lat, radius], n) =>
      [1, 0.68, 0.4, 0.17].map((share) => polygonFeature(window.MODEL.ring(
        [lng, lat], (a) => radius * share * (1 + 0.12 * Math.sin(2 * a + n * 2)), 0.2, 72))));
  }

  // 東京湾の構造体を真上から見た図。入れ子の四角形と骨組みで、超巨大建築のような山にする
  function bayStructure() {
    const { center, half, angle, satellites } = STORY.rubble.bay;
    const { toKm, toLngLat } = window.MODEL.projection(center);
    const fills = [];
    const lines = [];
    // 中心からの距離 size(km)、向き turn(度) の四角形の頂点
    const square = (cx, cy, size, turn) => [0, 1, 2, 3].map((i) => {
      const a = ((turn + 45 + i * 90) * Math.PI) / 180;
      return [cx + Math.cos(a) * size * Math.SQRT2, cy + Math.sin(a) * size * Math.SQRT2];
    });
    const closed = (points) => [...points, points[0]].map(([x, y]) => toLngLat(x, y));
    const pyramid = (cx, cy, size, levels) => {
      const corners = [];
      for (let level = 0; level < levels; level++) {
        const points = square(cx, cy, size * (1 - level / levels), angle);
        corners.push(points);
        fills.push(polygonFeature(closed(points)));
        lines.push(lineFeature(closed(points)));
      }
      // 稜線と、段ごとの筋交い
      for (let i = 0; i < 4; i++) {
        lines.push(lineFeature([corners[0][i], [cx, cy]].map(([x, y]) => toLngLat(x, y))));
        for (let level = 0; level + 1 < levels; level++) {
          lines.push(lineFeature([corners[level][i], corners[level + 1][(i + 1) % 4]].map(([x, y]) => toLngLat(x, y))));
        }
      }
    };
    pyramid(0, 0, half, 6);
    let previous = [0, 0];
    satellites.slice(0, 2).forEach(([lng, lat, size]) => {
      const [x, y] = toKm([lng, lat]);
      lines.push(lineFeature([previous, [x, y]].map((p) => toLngLat(...p))));
      pyramid(x, y, size, 3);
      previous = [x, y];
    });
    satellites.slice(2).forEach(([lng, lat, size]) => {
      const [x, y] = toKm([lng, lat]);
      lines.push(lineFeature([[0, 0], [x, y]].map((p) => toLngLat(...p))));
      pyramid(x, y, size, 3);
    });
    return { fills, lines };
  }

  function addLayers() {
    const { circle, outer } = STORY.zones;
    map.addSource("melt", { type: "geojson", data: collection([]) });
    map.addSource("wave", { type: "geojson", data: collection([]) });
    map.addSource("slums", { type: "geojson", data: collection(slumFeatures()) });
    map.addSource("zone-inner", { type: "geojson", data: polygonFeature(circle) });
    map.addSource("zone-circle", { type: "geojson", data: lineFeature(circle) });
    map.addSource("rubble", { type: "geojson", data: collection(rubbleFeatures()) });
    const bay = bayStructure();
    map.addSource("bay-fill", { type: "geojson", data: collection(bay.fills) });
    map.addSource("bay-line", { type: "geojson", data: collection(bay.lines) });
    map.addSource("zone-outer", { type: "geojson", data: lineFeature(outer) });

    const hidden = { visibility: "none" };
    map.addLayer({ id: "zone-inner", type: "fill", source: "zone-inner", layout: hidden,
      paint: { "fill-color": "#965ac8", "fill-opacity": 0.2 } });
    map.addLayer({ id: "melt-fill", type: "fill", source: "melt",
      paint: { "fill-color": "#be286e", "fill-opacity": 0.3 } });
    map.addLayer({ id: "melt-edge", type: "line", source: "melt",
      paint: { "line-color": "#ff5aa0", "line-width": 7, "line-blur": 7, "line-opacity": 0.85 } });
    map.addLayer({ id: "zone-circle", type: "line", source: "zone-circle",
      layout: { ...hidden, "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#e8c468", "line-opacity": 0.25,
        "line-width": ["interpolate", ["exponential", 2], ["zoom"], 7, 9, 11, 90] } });
    map.addLayer(pointsLayer);
    map.addLayer({ id: "rubble-fill", type: "fill", source: "rubble", layout: hidden,
      paint: { "fill-color": "#8d7b68", "fill-opacity": 0.42 } });
    map.addLayer({ id: "rubble-line", type: "line", source: "rubble", layout: hidden,
      paint: { "line-color": "#d8c7ac", "line-width": 1.2, "line-opacity": 0.9 } });
    map.addLayer({ id: "bay-fill", type: "fill", source: "bay-fill", layout: hidden,
      paint: { "fill-color": "#8d7b68", "fill-opacity": 0.3 } });
    map.addLayer({ id: "bay-line", type: "line", source: "bay-line", layout: hidden,
      paint: { "line-color": "#e3d3b8", "line-width": 1.2, "line-opacity": 0.85 } });
    map.addLayer({ id: "slums", type: "circle", source: "slums", layout: hidden,
      paint: { "circle-color": "#b9a98a", "circle-radius": 2.4, "circle-opacity": 0.85 } });
    map.addLayer({ id: "zone-circle-line", type: "line", source: "zone-circle", layout: hidden,
      paint: { "line-color": "#e8c468", "line-width": 2 } });
    map.addLayer({ id: "zone-outer", type: "line", source: "zone-outer", layout: hidden,
      paint: { "line-color": "#6fa8ff", "line-width": 2.5, "line-dasharray": [3, 2] } });
    map.addLayer({ id: "wave", type: "line", source: "wave",
      paint: { "line-color": "#d9b3ff", "line-width": 3, "line-blur": 2, "line-opacity": 0.7 } });
  }

  map.once("style.load", () => {
    addLayers();
    const relayout = () => {
      map.resize();
      measure();
      computeCameras();
      dirty = true;
    };
    $("legend-box").open = !phone.matches;
    window.addEventListener("resize", relayout);
    relayout();
    current = scrollProgress();
    requestAnimationFrame(frame);
  });
})();

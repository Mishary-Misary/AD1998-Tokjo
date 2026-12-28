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
  const wideLayout = window.matchMedia("(min-width: 840px)");
  const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const save = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* 保存できなくても動く */ } };

  // 動きを止めるかどうか。指定がなければ端末の設定に合わせる
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let still = load("tim-motion") ? load("tim-motion") === "off" : reducedMotion.matches;

  // ---------- 本文 ----------
  const formatTime = (minutes) => {
    const date = new Date(Date.UTC(2017, 11, 17) + Math.round(minutes) * 60000);
    const pad = (n) => String(n).padStart(2, "0");
    const weekday = "日月火水木金土"[date.getUTCDay()];
    return `12/${pad(date.getUTCDate())}(${weekday}) ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  };
  const timeOf = (step) => step.label || formatTime(step.time);
  // "序　予兆" の後ろ側を、部の短い名前として使う
  const shortPart = (part) => part.split("　").pop();

  // 出典は章の直下の注記として、1行にまとめる
  const basisNote = (keys) => {
    const refs = keys.filter((key) => key !== "draft").map((key) => {
      const source = STORY.sources[key];
      return source.url
        ? `<a href="${source.url}" target="_blank" rel="noopener" title="${source.title}">${source.label}</a>`
        : source.label;
    });
    const draft = keys.includes("draft") ? `<span class="tag">仮案を含む</span>` : "";
    return `<p class="note">${refs.length ? `<span>根拠：${refs.join("・")}</span>` : ""}${draft}</p>`;
  };

  const sections = steps.map((step, i) => {
    const section = document.createElement("section");
    section.className = "step";
    section.innerHTML = step.hero ? `
      <div class="article hero">
        <h1>${step.title}</h1>
        <p class="sub">${step.sub}</p>
        <p class="lead">${step.body}</p>
        <p class="meta">SCP「1998年」カノンの二次創作です。時刻・件数・地名の多くは作者の仮案で、事象の数は模式値です。</p>
        <button type="button" class="btn primary" id="start">記録を読み始める</button>
      </div>` : `
      <article class="article" aria-labelledby="h-${i}">
        <p class="kicker"><span class="part">${step.part || ""}</span><span class="time">${timeOf(step)}</span></p>
        <h2 id="h-${i}">${step.title}</h2>
        ${step.headline ? `<blockquote class="headline">${step.headline}</blockquote>` : ""}
        <p class="body">${step.body}</p>
        ${basisNote(step.basis)}
      </article>`;
    $("story").appendChild(section);
    return section;
  });

  $("credits").innerHTML = `
    <div class="credits-inner">
      <h2>この作品について</h2>
      <ul>
        <li>SCP財団Wiki 日本語版の「1998年」カノンに基づく二次創作で、すべてフィクションです。</li>
        <li>時刻、件数、地名、拠点の位置の多くは作者の仮案です。崩壊事象の数は見せ方のための模式値で、設定上の実数ではありません。</li>
        <li>圏央道と余災域の外周は手入力の概略線です。地図は現在のもので、作中世界のインフラとは異なります。</li>
      </ul>
      <h2>原作・出典</h2>
      <ul>
        ${Object.values(STORY.sources).filter((s) => s.url)
          .map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a>（${s.author}）</li>`).join("")}
      </ul>
      <h2>地図・地形データ</h2>
      <ul>
        <li>背景地図：国土地理院最適化ベクトルタイル（試験公開）を加工して作成</li>
        <li>海岸線：地球地図日本（国土地理院）、起伏：NOAA ETOPO1</li>
      </ul>
      <p class="small">本ページは上記を基にした二次創作で、
        <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.ja" target="_blank" rel="noopener">CC BY-SA 3.0</a> の下で公開します。</p>
    </div>`;

  // ---------- スクロール位置と章の移動 ----------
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

  function goTo(index) {
    const i = clamp(index, 0, steps.length - 1);
    measure();
    window.scrollTo({ top: centers[i] - window.innerHeight / 2, behavior: still ? "auto" : "smooth" });
    $("live").textContent = `${i + 1}／${steps.length}　${steps[i].title}`;
  }

  // ---------- 時系列バーと目次 ----------
  const parts = [];
  steps.forEach((step, i) => {
    if (!step.part) return;
    const last = parts[parts.length - 1];
    if (last && last.name === step.part) last.to = i;
    else parts.push({ name: step.part, from: i, to: i });
  });

  const partButtons = parts.map((part) => {
    const item = document.createElement("li");
    item.style.flexGrow = part.to - part.from + 1;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = shortPart(part.name);
    button.setAttribute("aria-label", `${part.name}へ移動`);
    button.addEventListener("click", () => goTo(part.from));
    item.appendChild(button);
    $("parts").appendChild(item);
    return button;
  });

  const tocGroups = [{ name: "冒頭", from: 0, to: 0 }, ...parts];
  $("toc-list").innerHTML = tocGroups.map((group) => `
    <h3>${group.name}</h3>
    <ol>${steps.slice(group.from, group.to + 1).map((step, n) => `
      <li><button type="button" data-step="${group.from + n}"><span class="time">${timeOf(step)}</span><span>${step.title}</span></button></li>`).join("")}
    </ol>`).join("");
  const tocButtons = [...$("toc-list").querySelectorAll("button")];
  tocButtons.forEach((button) => button.addEventListener("click", () => {
    $("toc").close();
    goTo(Number(button.dataset.step));
  }));

  // ---------- ボタンとダイアログ ----------
  let activeStep = -1;
  let dirty = true;
  $("start").addEventListener("click", () => goTo(1));
  $("prev").addEventListener("click", () => activeStep > 0 && goTo(activeStep - 1));
  $("next").addEventListener("click", () => activeStep < steps.length - 1 && goTo(activeStep + 1));
  $("toc-open").addEventListener("click", () => {
    $("toc").showModal();
    const current = tocButtons[activeStep];
    if (current) { current.focus(); current.scrollIntoView({ block: "center" }); }
  });
  $("view-open").addEventListener("click", () => $("view").showModal());
  document.querySelectorAll("dialog").forEach((dialog) => dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  }));

  // ---------- 凡例：いま画面にあるものだけを並べる ----------
  const rubbleSince = STORY.rubble.since;
  const has = (step, type) => Boolean(step.sites && step.sites.includes(type));
  const oneoffFrom = Math.min(...STORY.model.major.map((m) => m[3]));
  const LEGEND = [
    ["event", "主な地点", (s) => s.events],
    ["severe", "激甚な崩壊", (s, i) => i >= 2 && !s.quiet],
    ["mid", "中規模な崩壊", (s, i) => i >= 2 && !s.quiet],
    ["minor", "小規模な崩壊", (s, i) => i >= 2 && !s.quiet],
    ["trace", "過去の崩壊の跡", (s) => s.quiet],
    ["live", "繰り返す崩壊", (s) => s.live],
    ["anomaly", "軽微な時空間異常", (s) => s.anomaly],
    ["melt", "融解域", (s) => window.MODEL.meltShape(STORY, s.time).radius > 0.05],
    ["node", "結界・要石", (s) => s.nodes],
    ["oneoff", "関東外の単発災害", (s) => s.time >= oneoffFrom],
    ["rubble", "瓦礫の山", (s) => s.time >= rubbleSince],
    ["rim", "関東を囲む街", (s) => s.rim || has(s, "rim")],
    ["capital", "新都心", (s) => s.time >= STORY.sites.capital.since],
    ["ring", "圏央道", (s) => s.zones === "ref"],
    ["circle", "トーキョー・サークル", (s) => s.zones === "full"],
    ["autonomy", "特別自治区域・災下東京", (s) => s.zones === "full"],
    ["outer", "余災域の外周", (s) => s.zones === "full"],
    ["corp", "企業都市（候補）", (s) => has(s, "corp")],
    ["auto", "自治特区（候補）", (s) => has(s, "auto")],
    ["local", "周辺の自治区", (s) => has(s, "local")],
    ["slum", "スラム群", (s) => has(s, "corp")],
  ];
  const BASEMAP = [["pref", "都県界"], ["jr", "JR線"], ["rail", "私鉄・地下鉄"], ["highway", "高速道路"], ["road", "国道など"]];
  const legendList = (items) => `<ul>${items.map(([key, name]) => `<li><i class="key k-${key}"></i>${name}</li>`).join("")}</ul>`;

  function drawLegend(index) {
    const items = LEGEND.filter(([, , show]) => show(steps[index], index));
    $("legend").innerHTML = (items.length ? `<h2>この章の凡例</h2>${legendList(items)}` : "") + `<h2>背景地図</h2>${legendList(BASEMAP)}`;
  }

  // 広い画面では開いておく。利用者が開閉したら、その状態を保つ
  let legendOpen = window.matchMedia("(min-width: 1200px) and (min-height: 700px)").matches;
  function setLegend(open) {
    legendOpen = open;
    $("legend-toggle").setAttribute("aria-expanded", String(open));
    $("legend").hidden = !open || activeStep === 0;
  }
  $("legend-toggle").addEventListener("click", () => {
    setLegend(activeStep === 0 ? true : !legendOpen);
    if (activeStep === 0) $("legend").hidden = false;
    if (relayout) relayout();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("legend").hidden && !document.querySelector("dialog[open]")) {
      setLegend(false);
      $("legend-toggle").focus();
      if (relayout) relayout();
    }
  });

  // ---------- 章の表示 ----------
  const LEVELS = { "正常": "ok", "指定解除": "ok", "通報急増": "warn", "一部異常": "warn", "監視継続": "info", "再建中": "info" };

  function setChrome(index) {
    const step = steps[index];
    document.body.classList.toggle("at-hero", Boolean(step.hero));
    $("hud-area").textContent = step.area;
    $("hud-status").textContent = step.status;
    $("hud-status").dataset.level = LEVELS[step.status] || "danger";
    sections.forEach((s, n) => s.classList.toggle("active", n === index));
    tocButtons.forEach((b, n) => (n === index ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    parts.forEach((part, n) => {
      const current = index >= part.from && index <= part.to;
      if (current) partButtons[n].setAttribute("aria-current", "step");
      else partButtons[n].removeAttribute("aria-current");
      partButtons[n].style.setProperty("--fill", clamp((index - part.from + 1) / (part.to - part.from + 1), 0, 1));
    });
    $("toc-label").textContent = step.hero ? "目次" : step.title;
    $("toc-pos").textContent = `${index + 1}／${steps.length}`;
    $("prev").setAttribute("aria-disabled", String(index === 0));
    $("next").setAttribute("aria-disabled", String(index === steps.length - 1));
    drawLegend(index);
    setLegend(legendOpen);
  }

  // ---------- 通知 ----------
  function notify(text, level) {
    $("notice").hidden = !text;
    if (!text) return;
    $("notice").dataset.level = level || "info";
    $("notice-text").textContent = text;
    $("retry").hidden = level !== "danger";
  }
  $("retry").addEventListener("click", () => location.reload());

  // ---------- 配色 ----------
  const cssColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  let relayout = null;
  let applyTheme = () => {};
  const themeInputs = [...document.querySelectorAll('input[name="theme"]')];
  themeInputs.forEach((input) => {
    input.checked = input.value === (document.documentElement.dataset.theme || "auto");
    input.addEventListener("change", () => {
      if (input.value === "auto") delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = input.value;
      save("tim-theme", input.value);
      applyTheme();
    });
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme());
  $("still").checked = still;
  $("still").addEventListener("change", () => {
    still = $("still").checked;
    save("tim-motion", still ? "off" : "on");
    activeStep = -1;
    dirty = true;
  });

  // ---------- 地図 ----------
  // 地図を使えない環境でも、本文と章の移動は使えるようにする
  function textOnly() {
    notify("地図を表示できません。本文と目次は利用できます。", "danger");
    const update = () => {
      measure();
      const index = Math.round(scrollProgress());
      if (index !== activeStep) {
        activeStep = index;
        setChrome(index);
        $("hud-time").textContent = timeOf(steps[index]);
        $("hud-count").textContent = window.MODEL.countAt(STORY, steps[index].time).toLocaleString("ja-JP");
      }
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  let map, events, pointsLayer;
  try {
    events = window.MODEL.buildEvents(STORY, density);
    pointsLayer = window.PointsLayer.create(events, STORY.model.center, window.MODEL.projection(STORY.model.center));
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    map = new maplibregl.Map({
      container: "map",
      style: window.buildMapStyle(cssColor),
      center: [139.75, 35.68],
      zoom: 11,
      interactive: false,
      attributionControl: { compact: false },
    });
  } catch (error) {
    console.warn(error);
    textOnly();
    return;
  }

  // 一部のタイルだけの失敗では通知を出さない。読み込みが1秒を超えたときだけ知らせる
  let tileLoaded = false;
  const slow = setTimeout(() => { if (!tileLoaded && $("notice").hidden) notify("背景地図を読み込んでいます…"); }, 1000);
  map.on("sourcedata", (e) => {
    if (e.tile && !tileLoaded) {
      tileLoaded = true;
      clearTimeout(slow);
      notify("");
    }
  });
  map.on("error", (e) => {
    console.warn(e.error || e);
    if (tileLoaded) return;
    clearTimeout(slow);
    notify("背景地図を読み込めませんでした。通信環境を確認してください。", "danger");
  });

  // ---------- 地図上の注記 ----------
  // priority が小さいほど、ラベルの場所を先に確保する
  const markers = [];
  function addMarker(className, name, lng, lat, priority, side = "") {
    const element = document.createElement("div");
    element.className = className;
    const isPlace = className.startsWith("place");
    let label = element;
    if (isPlace) {
      element.textContent = name;
    } else {
      element.classList.add("marker");
      label = document.createElement("span");
      const [head, ...rest] = name.split("｜");
      const strong = document.createElement("b");
      strong.textContent = head;
      label.append(strong, rest.length ? ` ${rest.join(" ")}` : "");
      element.appendChild(label);
    }
    new maplibregl.Marker({ element }).setLngLat([lng, lat]).addTo(map);
    markers.push({ element, label, isPlace, priority, side });
    return element;
  }

  const places = STORY.places.map(([name, lng, lat, type]) => ({
    element: addMarker(`place ${type} hidden`, name, lng, lat, type === "pref" ? 9 : 10), type, name,
  }));
  // 4番目の値に "left" を指定すると、ラベルを点の左側から試す
  const nodeMarkers = STORY.nodes.map(([name, lng, lat, side]) =>
    addMarker("node hidden", name, lng, lat, 4, side));
  const eventMarkers = steps.map((step) =>
    (step.events || []).map(([name, lng, lat, side]) => addMarker("event hidden", name, lng, lat, 0, side)));
  const siteMarkers = {};
  const makeSites = (type, priority, list) => {
    siteMarkers[type] = list.map(([name, lng, lat, side]) =>
      addMarker(`site ${type} hidden`, name, lng, lat, priority, side));
  };
  makeSites("capital", 1, STORY.sites.capital.list);
  makeSites("corp", 5, STORY.sites.corp);
  makeSites("auto", 6, STORY.sites.auto);
  makeSites("local", 8, STORY.sites.local);
  makeSites("rim", 7, STORY.model.rim.map(([name, lng, lat]) => [name, lng, lat]));
  const majorMarkers = STORY.model.major.map(([name, lng, lat]) =>
    addMarker("major hidden", `${name}｜単発災害`, lng, lat, 2));
  const rubbleMarkers = [...STORY.rubble.list, [STORY.rubble.bay.name, ...STORY.rubble.bay.center]]
    .map(([name, lng, lat]) => addMarker("rubble hidden", name, lng, lat, 3, "left"));
  markers.sort((a, b) => a.priority - b.priority);
  const labelZoomRange = { pref: [0, 10.3], city: [8.6, 12.6], local: [11, 24] };

  function updateLabels() {
    const zoom = map.getZoom();
    places.forEach(({ element, type, name }) => {
      const [min, max] = labelZoomRange[type];
      // 新都心のラベルと重なる市名は隠す
      const capital = name === "前橋" && steps[activeStep] && steps[activeStep].time >= STORY.sites.capital.since;
      element.classList.toggle("hidden", Boolean(capital) || zoom < min || zoom >= max);
    });
  }

  // 重なるラベルは、位置を変えるか隠す（点は残す）
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  function declutter() {
    const area = map.getContainer().getBoundingClientRect();
    const inside = (r) => r.left >= area.left + 2 && r.right <= area.right - 2 && r.top >= area.top + 2 && r.bottom <= area.bottom - 2;
    // 画面の操作部品や本文の下には、ラベルを置かない
    const covers = [$("status"), $("timeline"), $("legend")];
    if (!wideLayout.matches && sections[activeStep]) covers.push(sections[activeStep].firstElementChild);
    const blocked = covers.filter((el) => !el.hidden && getComputedStyle(el).visibility !== "hidden")
      .map((el) => el.getBoundingClientRect());
    const shown = markers.filter((m) => !m.element.classList.contains("hidden"));
    const dots = shown.filter((m) => !m.isPlace).map((m) => ({ marker: m, rect: m.element.getBoundingClientRect() }));
    const taken = [];
    const free = (rect, self) => inside(rect)
      && !blocked.some((r) => overlaps(rect, r))
      && !taken.some((r) => overlaps(rect, r))
      && !dots.some((d) => d.marker !== self && overlaps(rect, d.rect));

    shown.forEach((marker) => {
      if (marker.isPlace) {
        const rect = marker.element.getBoundingClientRect();
        const ok = free(rect, marker);
        marker.element.classList.toggle("crowded", !ok);
        if (ok) taken.push(rect);
        return;
      }
      const dot = marker.element.getBoundingClientRect();
      const w = marker.label.offsetWidth;
      const h = marker.label.offsetHeight;
      const cx = (dot.left + dot.right) / 2;
      const cy = (dot.top + dot.bottom) / 2;
      const box = (left, top) => ({ left, top, right: left + w, bottom: top + h });
      const boxes = {
        right: box(dot.right + 4, cy - h / 2), left: box(dot.left - 4 - w, cy - h / 2),
        top: box(cx - w / 2, dot.top - 4 - h), bottom: box(cx - w / 2, dot.bottom + 4),
      };
      const order = marker.side === "left" ? ["left", "right", "top", "bottom"] : ["right", "left", "top", "bottom"];
      const pos = order.find((key) => free(boxes[key], marker));
      marker.label.dataset.pos = pos || "none";
      if (pos) taken.push(boxes[pos]);
    });
  }

  let lastDeclutter = 0;
  let declutterTimer = 0;
  function scheduleDeclutter() {
    clearTimeout(declutterTimer);
    if (performance.now() - lastDeclutter > 120) {
      lastDeclutter = performance.now();
      declutter();
    }
    declutterTimer = setTimeout(declutter, 160);
  }

  // ---------- カメラ ----------
  // 章ごとの範囲を、現在の画面サイズに合わせた中心とズームに変換する
  let cameras = [];
  function computeCameras() {
    const container = map.getContainer();
    const width = container.clientWidth;
    const height = container.clientHeight;
    const legendWidth = legendOpen && wideLayout.matches ? $("legend").offsetWidth || 320 : 0;
    cameras = steps.map(({ bounds: [w, s, e, n] }, i) => {
      // 本文や操作部品に隠れない範囲に、地図を収める
      const block = sections[i].firstElementChild;
      const padding = wideLayout.matches
        ? { top: 48, bottom: $("timeline").offsetHeight + 40, left: 48, right: legendWidth ? legendWidth + 40 : 48 }
        : { top: $("status").offsetHeight + 16, bottom: Math.min(block.offsetHeight + $("timeline").offsetHeight + 28, height * 0.66), left: 14, right: 14 };
      padding.right = Math.min(padding.right, width * 0.4);
      // 余白が画面より大きくなる場合は縮める
      const scale = Math.min(1, (height - 96) / Math.max(1, padding.top + padding.bottom));
      padding.top *= Math.max(0, scale);
      padding.bottom *= Math.max(0, scale);
      const camera = map.cameraForBounds([[w, s], [e, n]], { padding }) || { center: maplibregl.LngLat.convert([(w + e) / 2, (s + n) / 2]), zoom: 8 };
      const center = maplibregl.MercatorCoordinate.fromLngLat(camera.center);
      return { x: center.x, y: center.y, width: width / (512 * 2 ** camera.zoom) };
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

  // ---------- 描画 ----------
  let current = 0;
  let shownCount = -1;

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

  // 区部から広がるパルス。phase は 0〜1
  function drawWave(phase) {
    const waves = [0, 0.5].map((shift) => {
      const p = (phase + shift) % 1;
      return lineFeature(window.MODEL.ring(STORY.model.center, () => 2 + 120 * p, 0.04));
    });
    map.getSource("wave").setData(collection(waves));
  }

  function setStep(index) {
    const step = steps[index];
    activeStep = index;
    setChrome(index);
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
    pointsLayer.state.still = still ? 1 : 0;
    if (!step.wave) map.getSource("wave").setData(collection([]));
    else if (still) drawWave(0.35);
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

    const step = Math.round(progress);
    if (step !== activeStep) setStep(step);
    else updateLabels();
    $("hud-time").textContent = steps[step].label || formatTime(time);
    map.triggerRepaint();
    scheduleDeclutter();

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
    // 動きを止めているときは、章ごとの位置に切り替える
    const target = still ? Math.round(scrollProgress()) : scrollProgress();
    odd = !odd;
    if (dirty || Math.abs(target - current) > 0.0005) {
      // ホイールの段階的な入力をならす
      current = still || Math.abs(target - current) < 0.002 ? target : current + (target - current) * (1 - Math.pow(0.86, elapsed / 16.7));
      render(current);
      dirty = false;
    } else if (odd && !still) {
      // 静止中は点のまたたきだけなので、半分の頻度で再描画する
      map.triggerRepaint();
    }

    if (!still && steps[activeStep] && steps[activeStep].wave) drawWave((now / 3600) % 1);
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

  // 重ねる図形の色。配色を切り替えたら、もう一度当てる
  function overlayPaint() {
    const c = cssColor;
    return {
      "zone-inner": { "fill-color": c("--data-autonomy"), "fill-opacity": 0.18 },
      "melt-fill": { "fill-color": c("--data-melt"), "fill-opacity": 0.22 },
      "melt-edge": { "line-color": c("--data-melt"), "line-width": 2 },
      "zone-circle": { "line-color": c("--text"), "line-opacity": 0.12,
        "line-width": ["interpolate", ["exponential", 2], ["zoom"], 7, 9, 11, 90] },
      "rubble-fill": { "fill-color": c("--data-rubble"), "fill-opacity": 0.42 },
      "rubble-line": { "line-color": c("--data-rubble"), "line-width": 1.2 },
      "bay-fill": { "fill-color": c("--data-rubble"), "fill-opacity": 0.24 },
      "bay-line": { "line-color": c("--data-rubble"), "line-width": 1.2 },
      "slums": { "circle-color": c("--text-secondary"), "circle-radius": 2, "circle-opacity": 0.7 },
      "zone-circle-line": { "line-color": c("--text-secondary"), "line-width": 2 },
      "zone-outer": { "line-color": c("--primary"), "line-width": 2, "line-dasharray": [3, 2] },
      "wave": { "line-color": c("--primary"), "line-width": 2, "line-opacity": 0.8 },
    };
  }

  function pointColors() {
    const names = { severe: "severe", mid: "mid", minor: "minor", oneoff: "oneoff", anomaly: "anomaly", flash: "live", trace: "trace" };
    return Object.fromEntries(Object.entries(names).map(([key, token]) => [key, rgb(cssColor(`--data-${token}`))]));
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

    const paint = overlayPaint();
    const add = (id, type, source, layout = {}) => map.addLayer({ id, type, source, layout, paint: paint[id] });
    const hidden = { visibility: "none" };
    add("zone-inner", "fill", "zone-inner", hidden);
    add("melt-fill", "fill", "melt");
    add("melt-edge", "line", "melt");
    add("zone-circle", "line", "zone-circle", { ...hidden, "line-join": "round", "line-cap": "round" });
    pointsLayer.state.colors = pointColors();
    map.addLayer(pointsLayer);
    add("rubble-fill", "fill", "rubble", hidden);
    add("rubble-line", "line", "rubble", hidden);
    add("bay-fill", "fill", "bay-fill", hidden);
    add("bay-line", "line", "bay-line", hidden);
    add("slums", "circle", "slums", hidden);
    add("zone-circle-line", "line", "zone-circle", hidden);
    add("zone-outer", "line", "zone-outer", hidden);
    add("wave", "line", "wave");
  }

  map.once("style.load", () => {
    addLayers();
    applyTheme = () => {
      window.buildMapStyle(cssColor).layers.forEach((layer) => {
        if (!map.getLayer(layer.id)) return;
        Object.entries(layer.paint).forEach(([key, value]) => map.setPaintProperty(layer.id, key, value));
      });
      Object.entries(overlayPaint()).forEach(([id, paint]) =>
        Object.entries(paint).forEach(([key, value]) => map.setPaintProperty(id, key, value)));
      pointsLayer.state.colors = pointColors();
      map.triggerRepaint();
    };
    relayout = () => {
      document.body.classList.toggle("large-text", parseFloat(getComputedStyle(document.documentElement).fontSize) >= 24);
      map.resize();
      measure();
      // 凡例は時系列バーの上に置く
      document.documentElement.style.setProperty("--panel-bottom", `${$("timeline").offsetHeight + 24}px`);
      computeCameras();
      dirty = true;
    };
    window.addEventListener("resize", relayout);
    // 文字の大きさだけを変えた場合も、配置し直す
    new ResizeObserver(() => relayout()).observe($("timeline"));
    measure();
    current = scrollProgress();
    setStep(Math.round(current));
    relayout();
    document.fonts.ready.then(relayout);
    requestAnimationFrame(frame);
  });
})();

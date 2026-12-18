/*
 * 元のスクロール地図（../../data/story.js と ../../model.js）を Node で走らせ、
 * Wikidot 版（CSSのみ）に必要な値を data.json に書き出す。
 * 使い方: node wikidot/tools/extract_data.js   （tokyo-incident-map/ で実行）
 *
 * 出力する座標はすべて「地図の正方形に対する割合 0〜1」。
 *   x = (経度 - 136.9) / 4.8,  y = (38.3915 - 緯度) / 3.883   （緯度36.45度で縦横比を合わせた等距円筒）
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "../..");
globalThis.window = globalThis;
for (const f of ["data/terrain.js", "data/story.js", "model.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), "utf8"), { filename: f });
}
const { STORY, MODEL } = window;

const EXTENT = { west: 136.9, east: 141.7, north: 38.3915, south: 34.5085 };
const LON_SPAN = EXTENT.east - EXTENT.west;
const LAT_SPAN = EXTENT.north - EXTENT.south;
const pos = (lng, lat) => [(lng - EXTENT.west) / LON_SPAN, (EXTENT.north - lat) / LAT_SPAN];
const r4 = (v) => Math.round(v * 10000) / 10000;

const EPOCH = Date.UTC(2017, 11, 17);
const at = (y, mo, d, h = 0, mi = 0) => (Date.UTC(y, mo - 1, d, h, mi) - EPOCH) / 60000;
const d = (day, h, m = 0) => at(2017, 12, day, h, m);

const { chapters, model } = STORY;
const { toLngLat } = MODEL.projection(model.center);

// ---- 時刻の表示 -------------------------------------------------------------
const pad = (n) => String(n).padStart(2, "0");
function clockText(c, i) {
  if (c.label) return c.label;
  const dt = new Date(EPOCH + c.time * 60000);
  return `${dt.getUTCFullYear()}年${dt.getUTCMonth() + 1}月${dt.getUTCDate()}日 ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}`;
}
const rounded = (n) => {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1);
  return (Math.round(n / unit) * unit).toLocaleString("ja-JP");
};
function rateText(time) {
  const [span, unit] = time < 60 * 24 * 7 ? [60, "時"] : time < model.thinAfter ? [1440, "日"] : [43200, "月"];
  const n = MODEL.countAt(STORY, time) - MODEL.countAt(STORY, time - span);
  return n > 0 ? `約${rounded(n)}件/${unit}` : "—";
}

// ---- 章 ---------------------------------------------------------------------
const N = chapters.length;
const chapterOut = chapters.map((c, i) => {
  const count = MODEL.countAt(STORY, c.time);
  // 時刻が日付の章は「2017年12月17日（日）09:17」の形にする
  return {
    i, time: c.time, clock: clockText(c, i), part: c.part || "", area: c.area, status: c.status,
    title: c.title, sub: c.sub || "", headline: c.headline || "", body: c.body, hint: c.hint || "",
    basis: c.basis, count, countText: count.toLocaleString("ja-JP"), rate: rateText(c.time),
    bounds: c.bounds, hero: !!c.hero,
    flags: {
      anomaly: !!c.anomaly, nodes: !!c.nodes, rim: !!c.rim, major: !!c.major, rubble: !!c.rubble,
      zones: c.zones || "", sites: c.sites || [], wave: !!c.wave, live: !!c.live, quiet: !!c.quiet,
    },
    events: (c.events || []).map(([name, lng, lat, side]) => ({ name, p: pos(lng, lat).map(r4), side: side || "" })),
  };
});

// ---- 融解域（48頂点に間引く） --------------------------------------------------
const STEPS = 48;
const meltOut = chapters.map((c) => {
  const shape = MODEL.meltShape(STORY, c.time);
  if (!(shape.radius > 0.05)) {
    const [cx, cy] = pos(...model.center);
    return { radius: 0, pts: Array.from({ length: STEPS }, () => [r4(cx), r4(cy)]) };
  }
  const ring = MODEL.meltRing(STORY, shape); // 361点、東=0度から反時計回り
  const pts = Array.from({ length: STEPS }, (_, k) => pos(...ring[Math.round((k * 360) / STEPS)]).map(r4));
  return { radius: r4(shape.radius), pts };
});

// ---- 事象を層に分けて縮約 ------------------------------------------------------
const events = MODEL.buildEvents(STORY, 1);
const total = events.length / 4;
function rng(seed) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = rng(19980101);

// 通常の崩壊（種類1〜3）を時刻で区切る層。from/to は表示が増える区間、dots は縮約後の点の数
const SPLIT = [
  ["d0a", 0, d(17, 8, 30), 36],
  ["d0b", d(17, 8, 30), d(17, 9, 17), 48],
  ["d0c", d(17, 9, 17), d(17, 11, 57), 130],
  ["d1", d(17, 11, 57), d(17, 21), 210],
  ["d2", d(17, 21), d(18, 10), 210],
  ["d3", d(18, 10), d(19, 0), 230],
  ["d4", d(19, 0), d(19, 18), 230],
  ["d5", d(19, 18), at(2018, 1, 7), 250],
  ["d6", at(2018, 1, 7), at(2019, 3, 1), 250],
  ["d7", at(2019, 3, 1), at(2020, 3, 1), 200],
  ["d8", at(2020, 3, 1), at(2030, 4, 1), 260],
  ["d9", at(2030, 4, 1), at(2043, 12, 31), 220],
];
const buckets = new Map(SPLIT.map(([id]) => [id, []]));
const kind4 = [], live = [], anomaly = [];
for (let n = 0; n < total; n++) {
  const [east, north, time, kind] = events.subarray(n * 4, n * 4 + 4);
  const p = pos(...toLngLat(east, north));
  if (p[0] < -0.02 || p[0] > 1.02 || p[1] < -0.02 || p[1] > 1.02) continue; // 地図の外
  if (kind === 6) anomaly.push([p, 1]);
  else if (kind === 5) live.push([p, 1]);
  else if (kind === 4) kind4.push([p, 1]);
  else {
    const hit = SPLIT.find(([, a, b]) => time >= a && time < b);
    if (hit) buckets.get(hit[0]).push([p, kind]);
  }
}
const sample = (list, k) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, Math.min(k, a.length));
};
const pack = (id, from, to, list, k) => {
  const picked = sample(list, k).map(([p, kind]) => ({ p: p.map(r4), kind }));
  return { id, from, to, available: list.length, dots: picked };
};
const layers = SPLIT.map(([id, a, b, k]) => pack(id, id === "d0a" ? d(17, 6, 45) : a, b, buckets.get(id), k));
layers.push(pack("x3", d(18, 6), d(31, 12), kind4, 170));      // 関東外の単発災害
layers.push(pack("x4", at(2015, 5, 20), at(2015, 6, 1), anomaly, 110)); // 2015年の軽微な異常
layers.push(pack("x5", 0, 0, live, 70));                         // 終息まで繰り返す点（点滅）

// ---- 地点・ラベル --------------------------------------------------------------
const P = (list, extra = {}) => list.map(([name, lng, lat, side]) => ({ name, p: pos(lng, lat).map(r4), side: side || "", ...extra }));
const markers = {
  prefs: P(STORY.places.filter((x) => x[3] === "pref").map(([n, a, b]) => [n, a, b])),
  cities: P(STORY.places.filter((x) => x[3] === "city").map(([n, a, b]) => [n, a, b])),
  locals: P(STORY.places.filter((x) => x[3] === "local").map(([n, a, b]) => [n, a, b])),
  nodes: P(STORY.nodes),
  capital: P(STORY.sites.capital.list),
  corp: P(STORY.sites.corp),
  auto: P(STORY.sites.auto),
  local: P(STORY.sites.local),
  rim: P(model.rim.map(([n, a, b]) => [n, a, b])),
  major: P(model.major.map(([n, a, b]) => [n, a, b])),
};

// ---- 線・瓦礫 ------------------------------------------------------------------
const poly = (pts) => pts.map(([lng, lat]) => pos(lng, lat).map(r4));
const kmCircle = (lng, lat, km, n = 28) => {
  const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  const dLat = km / 111.32;
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return pos(lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat).map(r4);
  });
};
const bay = STORY.rubble.bay;
const bayAngle = (bay.angle * Math.PI) / 180;
const bayRect = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
  const x = sx * bay.half, y = sy * bay.half;
  const rx = x * Math.cos(bayAngle) - y * Math.sin(bayAngle);
  const ry = x * Math.sin(bayAngle) + y * Math.cos(bayAngle);
  const dLng = rx / (111.32 * Math.cos((bay.center[1] * Math.PI) / 180));
  return pos(bay.center[0] + dLng, bay.center[1] + ry / 111.32).map(r4);
});
const zones = {
  circle: poly(STORY.zones.circle),
  outer: poly(STORY.zones.outer),
  rubble: [
    ...STORY.rubble.list.map(([, lng, lat, km]) => kmCircle(lng, lat, km)),
    bayRect,
    ...bay.satellites.map(([lng, lat, km]) => kmCircle(lng, lat, km, 18)),
  ],
  rubbleMarkers: P([...STORY.rubble.list.map(([n, a, b]) => [n, a, b, "left"]), [bay.name, ...bay.center, ""]]),
  center: pos(...model.center).map(r4),
};

const out = {
  sources: STORY.sources, extent: EXTENT, N, chapters: chapterOut, melt: meltOut, layers, markers, zones,
  totals: { generated: total, kept: layers.reduce((s, l) => s + l.dots.length, 0) },
  parts: [...new Set(chapters.map((c) => c.part).filter(Boolean))],
};
fs.writeFileSync(path.join(__dirname, "data.json"), JSON.stringify(out));
console.log("events generated:", total, "| dots kept:", out.totals.kept);
console.log(layers.map((l) => `${l.id}:${l.dots.length}/${l.available}`).join(" "));
console.log("chapters:", N, "| counts:", chapterOut.map((c) => c.count).join(","));

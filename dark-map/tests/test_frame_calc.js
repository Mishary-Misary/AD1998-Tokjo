const C = require(require("path").join(__dirname, "..", "frame-calc.js"));
const assert = require("assert");
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);
// 倍率とm/px：MapLibre z10 at lat36 → 78271.5*cos36/1024
near(C.mppFromZoom(10, 36), 61.84, 0.05, "mpp z10");
near(C.zoomFromMpp(C.mppFromZoom(7.3, 35), 35), 7.3, 1e-9, "roundtrip");
// 地理院ズーム(256px)との対応：GSI z12 at lat36 = 126650/4096 = 30.9 m/px = ML z11
near(C.mppFromZoom(11, 36), 126650 / 4096, 0.1, "GSI z12 == ML z11");
// bbox往復
const bb = C.bboxFromCenterZoom([139.75, 35.66], 10.3, 720, 480);
const a = C.analyze(bb, 720, 480);
near(a.zoomML, 10.3, 1e-6, "zoom back");
near(a.mpp, C.mppFromZoom(10.3, 35.66), 0.2, "mpp"); // 中心緯度の違いによる微差
assert.equal(a.window.name, "tokyo");
// 日本全体
const j = C.analyze(C.bboxFromCenterZoom([137.5, 37.6], 4.9, 720, 480), 720, 480);
assert.equal(j.window.name, "japan");
// 関東
const k = C.analyze(C.bboxFromCenterZoom([139.7, 35.9], 7.6, 720, 480), 720, 480);
assert.equal(k.window.name, "kanto", JSON.stringify(k.windows));
// 都心：どの窓でも粗い → 切り出し
const c = C.analyze(C.bboxFromCenterZoom([139.75, 35.69], 11.8, 720, 480), 720, 480);
assert.equal(c.window, null); assert(c.crop);
near(c.crop.tolM, 0.5 * c.mpp, 1e-9, "crop tol");
assert(c.crop.widthKm > c.widthKm);
// 窓の外（九州の拡大）→ 窓なし
const q = C.analyze(C.bboxFromCenterZoom([130.4, 33.6], 8, 720, 480), 720, 480);
assert.equal(q.window, null);
// ---- 複数端末 ----
const ref = { name: "ノートPC", w: 1366, h: 768 };
const phone = { name: "スマホ縦", w: 390, h: 844 };
const wq = { name: "WQHD", w: 2560, h: 1440 };
const b0 = C.bboxFromCenterZoom([139.75, 35.69], 9.5, ref.w, ref.h);
// 端末が基準だけなら、従来の analyze と同じ
const one = C.analyzeMulti(b0, ref, [], "fit");
const old = C.analyze(b0, ref.w, ref.h);
near(one.mpp, old.mpp, 1e-6, "single == analyze"); assert.deepEqual(one.ext.max.map((v) => +v.toFixed(9)), one.ext.min.map((v) => +v.toFixed(9)));
// 縮尺固定：最大は最大の端末、最低は最小の端末（幅・高さ別々）
const fx = C.analyzeMulti(b0, ref, [phone, wq], "fixed");
near(fx.ext.mppMin, fx.ext.mppMax, 1e-9, "fixed scale");
near(fx.maxKm[0] / fx.minKm[0], 2560 / 390, 0.02, "fixed width ratio");
near(fx.maxKm[1] / fx.minKm[1], 1440 / 768, 0.02, "fixed height ratio (min=ノートPC高さ768)");
// 最低は全端末に含まれ、最大は全端末を含む
for (const it of fx.ext.items) { assert(C.contains(fx.ext.max, it.bbox)); assert(C.contains(it.bbox, fx.ext.min)); }
// 範囲に合わせる：基準の枠が全端末に必ず入る。最低 = 基準の枠
const ft = C.analyzeMulti(b0, ref, [phone, wq], "fit");
for (const it of ft.ext.items) assert(C.contains(it.bbox, b0.map((v, i) => v + (i < 2 ? 1e-9 : -1e-9))), it.name);
near(ft.ext.min[0], b0[0], 1e-6, "fit min==frame"); near(ft.ext.min[3], b0[3], 1e-6, "fit min==frame N");
// スマホ縦は幅で合わせるので、最も細かい縮尺（mppMin）は他の端末のもの
assert(ft.ext.fine.name !== "スマホ縦");
// 細かい端末（WQHD, 縮尺固定）が入ると、判定は最も細かい縮尺で行われる
const tight = C.analyzeMulti(C.bboxFromCenterZoom([139.75, 35.69], 11.5, 720, 480), { name: "pc", w: 720, h: 480 }, [], "fixed");
assert.equal(tight.window, null);
console.log("ok", {tokyo: a.mpp.toFixed(1), crop: c.crop.tolDeg, src: [a.source, c.source]});

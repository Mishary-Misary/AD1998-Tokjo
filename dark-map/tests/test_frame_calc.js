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
console.log("ok", {tokyo: a.mpp.toFixed(1), crop: c.crop.tolDeg, src: [a.source, c.source]});

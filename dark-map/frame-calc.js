/*
 * 表示範囲の計算（地図やDOMに依存しない部分）。frames.js が使う。node でもテストできる。
 *
 * 用語
 *   倍率(dark-map)       MapLibre の zoom。タイル512px基準。
 *   地理院地図ズーム     地理院地図（256px基準）のURLの数字。倍率 + 1 に当たる。
 *   m/px                 記事で地図を表示したとき、画面の1ピクセルが何mか。
 *   窓                   svgkit が書き出す1枚のSVG（範囲と細かさが決まっている）。config.py と合わせる。
 */
(function (root) {
  const M_PER_DEG = 111320;       // 緯度1度の長さ(m)
  const EQ_MPP = 78271.517;       // 倍率0・赤道での m/px（512px基準）
  const rad = (d) => (d * Math.PI) / 180;

  // 目安の値。画面の入力欄で変えられるものは、既定値としてここに置く。
  const DEFAULTS = {
    acceptPx: 1.5,    // 窓の簡略化の誤差が、画面で何pxまでなら粗さを許すか
    cropTolPx: 0.5,   // 切り出す詳細地図は、誤差を何pxにそろえるか
    marginPct: 12,    // 切り出す範囲に足す余白（枠の幅・高さに対する％。パンや少しの拡大の余裕）
    aMinMpp: 150,     // 手法Aの元データ（東京付近で頂点間隔 約400m）が使える限界の m/px
    bMinMpp: 5,       // 手法Bの元データ（最適化ベクトルタイル）の精度限界の目安の m/px
  };

  // config.py の WINDOWS と合わせる（粗い順）。tol は簡略化の許容誤差（度）。
  const WINDOWS = [
    { name: "japan", title: "日本全体", bbox: [122.0, 24.0, 154.5, 46.0], tol: 0.015, color: "#7fb8ff",
      layers: "海・陸・海岸線・都道府県界・幹線鉄道・高速・県名・大都市" },
    { name: "kanto", title: "関東", bbox: [135.7, 33.5377, 142.9, 39.3623], tol: 0.003, color: "#7fe0a8",
      layers: "上に加えて、1都6県の市区町村界・私鉄・国道・主要都市" },
    { name: "tokyo", title: "東京", bbox: [139.0, 35.2, 140.2, 36.0], tol: 0.0004, color: "#ffd27f",
      layers: "上に加えて、市区町村道（cls3）・駅名・地区名" },
  ];

  const cosd = (lat) => Math.cos(rad(lat));
  const center = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const spanM = (b) => {
    const lat = center(b)[1];
    return [(b[2] - b[0]) * M_PER_DEG * cosd(lat), (b[3] - b[1]) * M_PER_DEG];
  };
  const zoomFromMpp = (mpp, lat) => Math.log2((EQ_MPP * cosd(lat)) / mpp);
  const mppFromZoom = (z, lat) => (EQ_MPP * cosd(lat)) / Math.pow(2, z);
  const contains = (outer, inner) => outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
  const expand = (b, pct) => {
    const dx = ((b[2] - b[0]) * pct) / 100, dy = ((b[3] - b[1]) * pct) / 100;
    return [b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy];
  };

  // 中心・倍率・記事の表示サイズから、範囲(bbox)を出す
  function bboxFromCenterZoom(c, zoom, artW, artH) {
    const mpp = mppFromZoom(zoom, c[1]);
    const dLon = (artW * mpp) / (M_PER_DEG * cosd(c[1])) / 2;
    const dLat = (artH * mpp) / M_PER_DEG / 2;
    return [c[0] - dLon, c[1] - dLat, c[0] + dLon, c[1] + dLat];
  }

  /**
   * bbox（記事の表示で最大の範囲）と、そのときの最も細かい縮尺 mpp から、窓・切り出しを判定する。
   */
  function analyzeCore(bbox, mpp, opt) {
    const o = Object.assign({}, DEFAULTS, opt || {});
    const [wM, hM] = spanM(bbox);
    const c = center(bbox);
    const zoomML = zoomFromMpp(mpp, c[1]);
    const out = {
      bbox, center: c, widthKm: wM / 1000, heightKm: hM / 1000, mpp,
      zoomML, zoomGSI: zoomML + 1, window: null, crop: null, windows: [],
    };
    for (const w of WINDOWS) {
      const tolM = w.tol * M_PER_DEG;
      const inside = contains(w.bbox, bbox);
      const errPx = tolM / mpp;
      out.windows.push({ name: w.name, inside, errPx, ok: inside && errPx <= o.acceptPx });
    }
    const hit = out.windows.find((x) => x.ok);   // 粗い順に見て、最初に足りる窓
    if (hit) {
      const w = WINDOWS.find((x) => x.name === hit.name);
      out.window = { name: w.name, title: w.title, errPx: hit.errPx, layers: w.layers };
    } else {
      const cb = expand(bbox, o.marginPct);
      const [cw, ch] = spanM(cb);
      out.crop = { bbox: cb, tolDeg: (o.cropTolPx * mpp) / M_PER_DEG, tolM: o.cropTolPx * mpp, widthKm: cw / 1000, heightKm: ch / 1000, areaKm2: (cw / 1000) * (ch / 1000) };
    }
    // 元データの目安
    if (mpp >= o.aMinMpp) out.source = "A可";
    else if (mpp >= o.bMinMpp) out.source = "Bが必要";
    else out.source = "Bでも精度の限界";
    if (!out.windows.some((x) => x.inside)) out.note = "どの窓の範囲にも収まらない";
    return out;
  }

  /** 表示サイズが1つだけの場合。bbox: [西,南,東,北]、artW/artH: 記事での表示サイズ(px) */
  function analyze(bbox, artW, artH, opt) {
    const [wM] = spanM(bbox);
    return Object.assign(analyzeCore(bbox, wM / artW, opt), { artW, artH });
  }

  // ---------- 複数の端末 ----------
  // 画面の表示サイズ（CSS px）。ブラウザの枠や拡大設定で実際は変わるので、目安。
  const DEVICES = [
    { key: "pc-embed", name: "PC 記事内", w: 720, h: 480 },
    { key: "phone-embed", name: "スマホ 記事内", w: 360, h: 480 },
    { key: "phone-p", name: "スマホ縦", w: 390, h: 844 },
    { key: "phone-l", name: "スマホ横", w: 844, h: 390 },
    { key: "tab-p", name: "タブレット縦", w: 768, h: 1024 },
    { key: "tab-l", name: "タブレット横", w: 1024, h: 768 },
    { key: "laptop", name: "ノートPC", w: 1366, h: 768 },
    { key: "fhd", name: "フルHD（全画面）", w: 1920, h: 1080 },
    { key: "wqhd", name: "WQHD（全画面）", w: 2560, h: 1440 },
  ];

  // 中心 c を共通にして、縮尺 mpp で w×h px が映す範囲
  function bboxAround(c, mpp, w, h) {
    const dLon = (w * mpp) / (M_PER_DEG * cosd(c[1])) / 2;
    const dLat = (h * mpp) / M_PER_DEG / 2;
    return [c[0] - dLon, c[1] - dLat, c[0] + dLon, c[1] + dLat];
  }

  /**
   * 枠 frame（{w,h}: 画面上の大きさ）が地図の bbox0 を映しているとき、各端末（devs）では何が映るか。
   *   mode "fit"  : bbox0 を「最低表示範囲」として全端末で共有する。端末ごとに縮尺を変えて、
   *                 bbox0 が必ず入るようにする。端末の形に応じて、上下または左右にはみ出す。
   *   mode "fixed": 枠の縮尺（1pxの長さ）を全端末でそろえる。大きい画面ほど広く映る。
   * 戻り値の max = 全端末の範囲を合わせた最大（余白を含む）、min = 全端末に共通して映る最低。
   * devs が空のときは、枠そのものを1つの端末として扱う。
   */
  function deviceExtents(bbox0, frame, devs, mode) {
    const c = center(bbox0);
    const [w0, h0] = spanM(bbox0);
    const mpp0 = w0 / frame.w;
    const list = devs && devs.length ? devs : [{ name: "基準枠", w: frame.w, h: frame.h }];
    const uniq = list.filter((d, i, a) => a.findIndex((x) => x.w === d.w && x.h === d.h) === i);
    const items = uniq.map((d) => {
      const mpp = mode === "fixed" ? mpp0 : Math.max(w0 / d.w, h0 / d.h);
      return { name: d.name, w: d.w, h: d.h, mpp, bbox: bboxAround(c, mpp, d.w, d.h), zoomML: zoomFromMpp(mpp, c[1]) };
    });
    const max = [Math.min(...items.map((i) => i.bbox[0])), Math.min(...items.map((i) => i.bbox[1])), Math.max(...items.map((i) => i.bbox[2])), Math.max(...items.map((i) => i.bbox[3]))];
    const min = mode === "fixed"
      ? [Math.max(...items.map((i) => i.bbox[0])), Math.max(...items.map((i) => i.bbox[1])), Math.min(...items.map((i) => i.bbox[2])), Math.min(...items.map((i) => i.bbox[3]))]
      : bbox0.slice();
    const [mw, mh] = spanM(min);
    // 端末ごとの、最低範囲からのはみ出し（片側あたり、km）
    items.forEach((i) => {
      const [iw, ih] = spanM(i.bbox);
      i.ovX = Math.max(0, (iw - mw) / 2) / 1000;
      i.ovY = Math.max(0, (ih - mh) / 2) / 1000;
    });
    const fine = items.reduce((a, b) => (b.mpp < a.mpp ? b : a));
    const coarse = items.reduce((a, b) => (b.mpp > a.mpp ? b : a));
    return { center: c, mpp0, items, max, min, fine, coarse, mppMin: fine.mpp, mppMax: coarse.mpp,
      ovX: Math.max(...items.map((i) => i.ovX)), ovY: Math.max(...items.map((i) => i.ovY)) };
  }

  /** 複数端末の場面を調べる。窓は「最大範囲が収まるか」、細かさは「最も細かい縮尺」で判定する。 */
  function analyzeMulti(bbox0, frame, devs, mode, opt) {
    const ext = deviceExtents(bbox0, frame, devs, mode);
    const a = analyzeCore(ext.max, ext.mppMin, opt);
    const [mw, mh] = spanM(ext.min);
    a.ext = ext;
    a.minKm = [mw / 1000, mh / 1000];
    a.maxKm = [a.widthKm, a.heightKm];
    return a;
  }

  const api = { DEFAULTS, WINDOWS, DEVICES, M_PER_DEG, spanM, center, zoomFromMpp, mppFromZoom, contains, expand, bboxFromCenterZoom, bboxAround, analyze, analyzeCore, deviceExtents, analyzeMulti };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FrameCalc = api;
})(typeof window !== "undefined" ? window : globalThis);

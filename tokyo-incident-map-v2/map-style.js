/*
 * ベースマップの定義。色は style.css の --map-* を読み取る（ライトとダークで変わる）。
 * データ: 国土地理院最適化ベクトルタイル（試験公開）
 * https://github.com/gsi-cyberjapan/optimal_bvmap
 */
(function () {
  const code = (...values) => ["in", ["get", "vt_code"], ["literal", values]];
  const category = (...values) => ["in", ["get", "vt_rdctg"], ["literal", values]];
  const isJR = ["==", ["get", "vt_rtcode"], "JR"];
  const underground = ["in", ["get", "vt_railstate"], ["literal", ["トンネル", "地下"]]];
  const widthByZoom = (...stops) => ["interpolate", ["linear"], ["zoom"], ...stops];
  const rounded = { "line-cap": "round", "line-join": "round" };

  const line = (id, sourceLayer, paint, extra = {}) => ({
    id, type: "line", source: "gsi", "source-layer": sourceLayer, layout: rounded, paint, ...extra,
  });
  const fill = (id, sourceLayer, color) => ({
    id, type: "fill", source: "gsi", "source-layer": sourceLayer, paint: { "fill-color": color },
  });

  // color は CSS 変数の値を返す関数
  window.buildMapStyle = (color) => {
    const C = {
      sea: color("--map-sea"), land: color("--map-land"), coast: color("--map-coast"), river: color("--map-river"),
      pref: color("--map-pref"), muni: color("--map-muni"), highway: color("--map-highway"), road: color("--map-road"),
      roadMinor: color("--map-road-minor"), jr: color("--map-jr"), rail: color("--map-rail"),
    };
    return {
      version: 8,
      sources: {
        gsi: {
          type: "vector",
          minzoom: 4,
          maxzoom: 16,
          tiles: ["pmtiles://https://cyberjapandata.gsi.go.jp/xyz/optimal_bvmap-v1/optimal_bvmap-v1.pmtiles/{z}/{x}/{y}"],
          attribution: '<a href="https://github.com/gsi-cyberjapan/optimal_bvmap" target="_blank" rel="noopener">国土地理院最適化ベクトルタイル</a>を加工して作成',
        },
      },
      layers: [
        // 低ズームのタイルは陸地を AdmArea で持つため、背景は海色にする
        { id: "background", type: "background", paint: { "background-color": ["step", ["zoom"], C.sea, 8, C.land] } },
        fill("land", "AdmArea", C.land),
        fill("water", "WA", C.sea),
        line("river", "RvrCL", { "line-color": C.river, "line-width": widthByZoom(8, 0.5, 14, 2) }),
        line("coast", "Cstline", { "line-color": C.coast, "line-width": 1 }),

        line("road-minor", "RdCL", { "line-color": C.roadMinor, "line-width": widthByZoom(12, 0.4, 15, 1.5) },
          { minzoom: 12, filter: category("市区町村道等") }),
        line("road-main", "RdCL", { "line-color": C.road, "line-width": widthByZoom(7, 0.4, 11, 1, 15, 3) },
          { filter: category("主要道路", "国道", "都道府県道") }),
        line("road-highway", "RdCL", { "line-color": C.highway, "line-width": widthByZoom(7, 0.6, 11, 1.6, 15, 4) },
          { filter: category("高速自動車国道等") }),

        line("rail-other", "RailCL",
          { "line-color": C.rail, "line-width": widthByZoom(7, 0.5, 11, 1, 15, 2.5),
            "line-opacity": ["case", underground, 0.45, 1] },
          { filter: ["!", isJR] }),
        line("rail-jr", "RailCL",
          { "line-color": C.jr, "line-width": widthByZoom(7, 0.8, 11, 1.6, 15, 3.5),
            "line-opacity": ["case", underground, 0.45, 0.8] },
          { filter: isJR }),

        line("boundary-muni", "AdmBdry", { "line-color": C.muni, "line-width": 1 },
          { minzoom: 9, filter: code(1212) }),
        line("boundary-pref", "AdmBdry",
          { "line-color": C.pref, "line-width": widthByZoom(7, 1, 12, 2), "line-dasharray": [4, 2], "line-opacity": 0.8 },
          { filter: code(1211) }),
      ],
    };
  };
})();

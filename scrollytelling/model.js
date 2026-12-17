/*
 * 崩壊点と崩壊域の模式モデル。画面描画とは独立。
 */
(function () {
  const KM_PER_DEG = 111.32;

  // 再読込しても同じ配置になるよう、種を固定した乱数を使う
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // [[x, y], ...] の折れ線を x で線形補間する
  function interpolate(table, x) {
    if (x <= table[0][0]) return table[0][1];
    for (let i = 1; i < table.length; i++) {
      const [x0, y0] = table[i - 1];
      const [x1, y1] = table[i];
      if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return table[table.length - 1][1];
  }

  function inside([lng, lat], polygon) {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) result = !result;
    }
    return result;
  }

  function offset([lng, lat], eastKm, northKm) {
    return [lng + eastKm / (KM_PER_DEG * Math.cos((lat * Math.PI) / 180)), lat + northKm / KM_PER_DEG];
  }

  function point(coordinates, t, magnitude, pulse) {
    return { type: "Feature", geometry: { type: "Point", coordinates }, properties: { t, m: magnitude, pulse } };
  }

  function buildPoints({ model, land, nodes, chapters }) {
    const random = mulberry32(20171217);
    const features = [];
    const arrival = model.front.map(([t, r]) => [r, t]);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

    const sample = () => {
      let u = random();
      const [, sigma] = model.mixture.find(([share]) => (u -= share) <= 0) || model.mixture[0];
      return { east: gauss() * sigma * 1.1, north: gauss() * sigma };
    };

    // 本震: 中心に近いほど密で激しい
    let made = 0;
    while (made < model.points) {
      const { east, north } = sample();
      const coordinates = offset(model.center, east, north);
      if (!inside(coordinates, land)) continue;
      made++;

      const distance = Math.hypot(east, north);
      const front = interpolate(arrival, distance);
      const kind = random();
      let t = front - 90 * Math.log(1 - random() * 0.95) * Math.min(1, distance / 15);
      if (kind < 0.07) t = model.onset + random() * Math.max(0, front - model.onset); // 前線より先に飛び火する
      else if (kind < 0.17) t = front + random() * 1500; // 余震
      const severity = Math.exp(-distance / 30) * 2 + random() * random() * 1.6;
      const magnitude = severity > 2 ? 3 : severity > 1 ? 2 : 1;
      features.push(point(coordinates, Math.min(t, model.end), magnitude, made % 23 === 0));
    }

    // 予兆: 結界・要石の周辺
    const precursor = chapters[1].time;
    nodes.forEach(([, lng, lat]) => {
      for (let n = 0; n < 7; n++) {
        const coordinates = offset([lng, lat], gauss() * 2.5, gauss() * 2.5);
        features.push(point(coordinates, precursor - 45 + random() * 44, 1, true));
      }
    });

    // 飛び地
    model.outliers.forEach(([lng, lat, count, radius, time]) => {
      for (let n = 0; n < count; n++) {
        const coordinates = offset([lng, lat], gauss() * radius, gauss() * radius);
        if (!inside(coordinates, land)) continue;
        features.push(point(coordinates, Math.min(time + (random() - 0.5) * 420, model.end), random() < 0.15 ? 2 : 1, n % 6 === 0));
      }
    });

    return features;
  }

  // 輪郭を揺らした円。phase を固定すると同じ形のまま大きさだけが変わる
  function blob(center, radiusKm, roughness = 0.16, stretch = 1.1) {
    const ring = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const noise = Math.sin(3 * a + 1.7) * 0.5 + Math.sin(7 * a + 0.4) * 0.3 + Math.sin(17 * a + 2.9) * 0.2;
      const r = radiusKm * (1 + roughness * noise);
      ring.push(offset(center, Math.cos(a) * r * stretch, Math.sin(a) * r));
    }
    return ring;
  }

  window.MODEL = { buildPoints, blob, interpolate };
})();

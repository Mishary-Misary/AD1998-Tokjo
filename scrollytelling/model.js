/*
 * 崩壊事象と融解域の模式モデル。画面描画とは独立。
 *
 * 事象は1件につき4つの値（東距離km, 北距離km, 発生時刻, 種類）を並べた配列で返す。
 * 種類: 1=小規模 2=中規模 3=激甚 4=関東外の単発 5=終息まで繰り返し起きる点（点滅表示用）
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

  function inside(x, y, polygon) {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i][0];
      const yi = polygon[i][1];
      const xj = polygon[j][0];
      const yj = polygon[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
    }
    return result;
  }

  // 経緯度と、中心からの距離(km)を相互に変換する
  function projection([lng0, lat0]) {
    const kx = KM_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
    return {
      toKm: ([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * KM_PER_DEG],
      toLngLat: (east, north) => [lng0 + east / kx, lat0 + north / KM_PER_DEG],
    };
  }

  function buildEvents(story, density = 1) {
    const { model, nodes, zones, chapters } = story;
    const random = mulberry32(20171217);
    const { toKm } = projection(model.center);
    const land = story.land.map(toKm);
    const wideLand = story.wideLand.map(toKm);
    const circle = zones.circle.map(toKm);
    const outer = zones.outer.concat(zones.outerSea).map(toKm);
    const arrival = model.front.map(([t, r]) => [r, t]);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

    const values = [];
    const add = (east, north, time, kind) => values.push(east, north, time, kind);

    const sample = () => {
      let u = random();
      let sigma = model.mixture[0][1];
      for (const [share, s] of model.mixture) {
        if ((u -= share) <= 0) {
          sigma = s;
          break;
        }
      }
      return [gauss() * sigma * 1.1, gauss() * sigma];
    };
    const severity = (east, north) => {
      const value = Math.exp(-Math.hypot(east, north) / 25) * 0.9 + random();
      return value > 1.55 ? 3 : value > 1.15 ? 2 : 1;
    };
    // 条件を満たすまで引き直す
    const draw = (accept) => {
      for (let attempt = 0; attempt < 400; attempt++) {
        const [east, north] = sample();
        if (accept(east, north)) return [east, north];
      }
      return null;
    };

    model.phases.forEach(([from, to, count, area]) => {
      const total = Math.round(count * density);
      for (let n = 0; n < total; n++) {
        // 時間とともに増えるように、期間の後ろほど密にする（長い終息期は逆に減らす）
        const time = area === "zones" ? from + (to - from) * random() ** 1.8 : from + (to - from) * Math.sqrt(random());
        let position;
        if (area === "zones") {
          const where = random();
          if (where < 0.8) position = draw((e, v) => inside(e, v, circle) && inside(e, v, land));
          else if (where < 0.98) position = draw((e, v) => !inside(e, v, circle) && inside(e, v, outer) && inside(e, v, land));
          else position = draw((e, v) => inside(e, v, land));
        } else {
          const reach = random() < 0.04 ? Infinity : interpolate(model.front.map(([t, r]) => [t, r]), time);
          position = draw((e, v) => Math.hypot(e, v) <= reach && inside(e, v, land));
        }
        if (position) add(position[0], position[1], time, severity(position[0], position[1]));
      }
    });

    // 予兆: 結界・要石の周辺
    const precursor = chapters[1].time;
    nodes.forEach(([, lng, lat]) => {
      const [x, y] = toKm([lng, lat]);
      for (let n = 0; n < 25; n++) add(x + gauss() * 2.5, y + gauss() * 2.5, precursor - 45 + random() * 44, 1);
    });

    // 飛び地
    model.outliers.forEach(([lng, lat, count, radius, time]) => {
      const [x, y] = toKm([lng, lat]);
      const total = Math.round(count * density);
      for (let n = 0; n < total; n++) {
        const east = x + gauss() * radius;
        const north = y + gauss() * radius;
        if (inside(east, north, land)) add(east, north, time + (random() - 0.3) * 600, random() < 0.15 ? 2 : 1);
      }
    });

    // 関東の外の単発災害
    const { count, from, to, minKm, maxKm } = model.oneOff;
    for (let made = 0; made < count; ) {
      const angle = random() * Math.PI * 2;
      const radius = minKm + (maxKm - minKm) * random() ** 1.5;
      const east = Math.cos(angle) * radius;
      const north = Math.sin(angle) * radius;
      if (!inside(east, north, wideLand)) continue;
      add(east, north, from + (to - from) * random() ** 3, 4);
      made++;
    }

    // 環の内側でしばしば、外周の内側で時おり起きる崩壊（点滅表示）
    const live = (total, accept) => {
      for (let n = 0; n < total; n++) {
        const position = draw(accept);
        if (position) add(position[0], position[1], 0, 5);
      }
    };
    live(700, (e, v) => inside(e, v, circle) && inside(e, v, land));
    live(220, (e, v) => !inside(e, v, circle) && inside(e, v, outer) && inside(e, v, land));

    return new Float32Array(values);
  }

  // 中心から角度ごとに伸ばした線が、多角形の辺に当たるまでの距離
  function rayDistance(angle, polygon) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let best = 0;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[j];
      const ex = polygon[i][0] - ax;
      const ey = polygon[i][1] - ay;
      const cross = dx * ey - dy * ex;
      if (Math.abs(cross) < 1e-9) continue;
      const along = (ax * ey - ay * ex) / cross;
      const edge = (ax * dy - ay * dx) / cross;
      if (along > 0 && edge >= 0 && edge <= 1) best = Math.max(best, along);
    }
    return best;
  }

  const wobble = (a) => Math.sin(3 * a + 1.7) * 0.5 + Math.sin(7 * a + 0.4) * 0.3 + Math.sin(17 * a + 2.9) * 0.2;

  // 輪郭を揺らした閉曲線。radiusAt(角度) が半径(km)を返す
  function ring(center, radiusAt, roughness) {
    const { toLngLat } = projection(center);
    const points = [];
    for (let i = 0; i <= 144; i++) {
      const a = ((i % 144) / 144) * Math.PI * 2;
      const r = radiusAt(a) * (1 + roughness * wobble(a));
      points.push(toLngLat(Math.cos(a) * r, Math.sin(a) * r));
    }
    return points;
  }

  function meltShape(story, time) {
    const { model, zones } = story;
    const column = (index) => interpolate(model.melt.map((row) => [row[0], row[index]]), time);
    return { radius: column(1), weight: column(2), scale: column(3) };
  }

  function meltRing(story, { radius, weight, scale }) {
    const { toKm } = projection(story.model.center);
    const circle = story.zones.circle.map(toKm);
    return ring(story.model.center,
      (a) => (1 - weight) * radius + weight * scale * rayDistance(a, circle),
      0.16 - 0.08 * weight);
  }

  window.MODEL = { buildEvents, meltShape, meltRing, ring, interpolate, projection, mulberry32 };
})();

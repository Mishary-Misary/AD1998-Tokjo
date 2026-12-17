/*
 * 崩壊事象と融解域の模式モデル。画面描画とは独立。
 *
 * 事象は1件につき4つの値（東距離km, 北距離km, 発生時刻, 種類）を並べた配列で返す。
 * 種類: 1=小規模 2=中規模 3=激甚 4=関東外の主な単発 5=終息まで繰り返し起きる点（点滅表示） 6=2015年の軽微な異常
 * 画面の累計件数は countAt() が設計値から返す。点の数は描画の負荷に合わせて間引く。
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

  // 経緯度と、中心からの距離(km)を相互に変換する
  function projection([lng0, lat0]) {
    const kx = KM_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
    return {
      toKm: ([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * KM_PER_DEG],
      toLngLat: (east, north) => [lng0 + east / kx, lat0 + north / KM_PER_DEG],
    };
  }

  let grid = null;
  // data/terrain.js の格子。下位7ビットが事象の起こりやすさ、最上位ビットが陸地と東京湾
  function cell(lng, lat) {
    const t = window.TERRAIN;
    if (!grid) grid = Uint8Array.from(atob(t.data), (c) => c.charCodeAt(0));
    const col = Math.floor((lng - t.west) / t.step);
    const row = Math.floor((lat - t.south) / t.step);
    return col >= 0 && col < t.cols && row >= 0 && row < t.rows ? grid[row * t.cols + col] : 0;
  }

  // 時刻 time までの累計件数（画面の数字）。phases の設計値から直接求める
  function countAt(story, time) {
    const { model } = story;
    const share = (from, to, curve) => {
      const s = Math.min(1, Math.max(0, (time - from) / (to - from)));
      return curve === "rise" ? s * s : s;
    };
    const [from, to, precursors] = model.precursor;
    let total = precursors * share(from, to);
    for (const [start, stop, count, curve] of model.phases) total += count * share(start, stop, curve);
    return Math.round(total);
  }

  function buildEvents(story, density = 1) {
    const { model, nodes } = story;
    const random = mulberry32(20171217);
    const { toKm, toLngLat } = projection(model.center);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    // 関東から離れるほど地形の影響を弱め、平野の都市に点が集まりすぎないようにする
    const weightAt = (east, north) => {
      const value = cell(...toLngLat(east, north));
      const weight = (value & 127) / 127;
      if (!(value & 128)) return weight;
      const far = Math.min(1, Math.max(0, (Math.hypot(east, north) - 90) / 80));
      return weight + (0.55 - weight) * far;
    };

    let values = new Float32Array(1 << 20);
    let length = 0;
    const add = (east, north, time, kind) => {
      if (length + 4 > values.length) {
        const bigger = new Float32Array(values.length * 2);
        bigger.set(values);
        values = bigger;
      }
      values[length++] = east;
      values[length++] = north;
      values[length++] = time;
      values[length++] = kind;
    };

    const severity = (east, north) => {
      const value = Math.exp(-Math.hypot(east, north) / 25) * 0.9 + random();
      return value > 1.55 ? 3 : value > 1.15 ? 2 : 1;
    };

    // 混合ガウス分布から引き、地形と前線に応じた確率で採用する。境界で打ち切らない
    const draw = (mixture, reach = Infinity) => {
      for (let attempt = 0; attempt < 200; attempt++) {
        let u = random();
        let sigma = mixture[0][1];
        for (const [share, s] of mixture) {
          sigma = s;
          if ((u -= share) <= 0) break;
        }
        const east = gauss() * sigma * 1.1;
        const north = gauss() * sigma;
        const over = Math.hypot(east, north) - reach;
        const front = over > 0 ? Math.exp(-over / (0.25 * reach + 0.5)) + 0.01 : 1;
        if (random() < weightAt(east, north) * front) return [east, north];
      }
      return null;
    };

    model.phases.forEach(([from, to, count, curve, mixture]) => {
      // 長期の分は点を間引いて描く（画面の累計は間引かない）
      const ratio = from >= model.thinAfter ? model.thinRatio : 1;
      const total = Math.round(count * ratio * density);
      for (let n = 0; n < total; n++) {
        const time = from + (to - from) * (curve === "rise" ? Math.sqrt(random()) : random());
        const reach = mixture === "disaster" ? interpolate(model.front, time) : Infinity;
        const position = draw(model.mixtures[mixture], reach);
        if (position) add(position[0], position[1], time, severity(position[0], position[1]));
      }
    });

    // 2015年の軽微な時空間異常（累計には数えない）
    const early = model.anomaly2015;
    for (let n = 0; n < Math.round(early.count * density); n++) {
      const position = draw(early.mixture);
      if (position) add(position[0], position[1], early.from + (early.to - early.from) * random(), 6);
    }

    // 予兆: 結界・要石の周辺
    const [start, stop, precursors] = model.precursor;
    nodes.forEach(([, lng, lat]) => {
      const [x, y] = toKm([lng, lat]);
      for (let n = 0; n < precursors / nodes.length; n++) {
        add(x + gauss() * 2.5, y + gauss() * 2.5, start + random() * (stop - start), 1);
      }
    });

    // まとまった被害。いくつかの小さな塊と広い裾に分け、丸く固まらないようにする
    const patch = (lng, lat, count, radius, time, kindOf) => {
      const [x, y] = toKm([lng, lat]);
      const cores = Array.from({ length: 5 }, () => [x + gauss() * radius, y + gauss() * radius]);
      for (let n = 0; n < Math.round(count * density); n++) {
        const wide = random() < 0.4;
        const [cx, cy] = wide ? [x, y] : cores[Math.floor(random() * cores.length)];
        const spread = wide ? radius * 2.6 : radius * 0.7;
        const east = cx + gauss() * spread;
        const north = cy + gauss() * spread;
        if (random() < weightAt(east, north)) add(east, north, time + (random() - 0.3) * 600, kindOf());
      }
    };
    const mild = () => (random() < 0.15 ? 2 : 1);
    model.outliers.forEach(([lng, lat, count, radius, time]) => patch(lng, lat, count, radius, time, mild));
    model.rim.forEach(([, lng, lat, time]) => patch(lng, lat, model.rimCount, model.rimRadius, time, mild));
    model.major.forEach(([, lng, lat, time]) => patch(lng, lat, model.majorCount, model.majorRadius, time, () => 4));

    // 関東の外の小さな単発災害。街に限らず、山中や沿岸にも散らす
    const { count, from, to, minKm, maxKm } = model.scattered;
    for (let made = 0, tries = 0; made < count && tries < count * 40; tries++) {
      const angle = random() * Math.PI * 2;
      const radius = minKm + (maxKm - minKm) * random() ** 1.3;
      const east = Math.cos(angle) * radius;
      const north = Math.sin(angle) * radius;
      if (random() > (cell(...toLngLat(east, north)) & 128 ? 1 : 0.12)) continue;
      made++;
      const size = Math.round((4 + 36 * random() ** 3) * density);
      const spread = 1 + 6 * random();
      const time = from + (to - from) * random() ** 2.5;
      for (let n = 0; n < size; n++) add(east + gauss() * spread, north + gauss() * spread, time + random() * 600, 4);
    }

    // 終息まで繰り返し起きる崩壊（点滅表示）
    for (let n = 0; n < 900; n++) {
      const position = draw(model.mixtures.after);
      if (position) add(position[0], position[1], 0, 5);
    }

    return values.subarray(0, length);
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
  function ring(center, radiusAt, roughness, steps = 144) {
    const { toLngLat } = projection(center);
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const a = ((i % steps) / steps) * Math.PI * 2;
      const r = radiusAt(a) * (1 + roughness * wobble(a));
      points.push(toLngLat(Math.cos(a) * r, Math.sin(a) * r));
    }
    return points;
  }

  function meltShape(story, time) {
    const { model } = story;
    const column = (index) => interpolate(model.melt.map((row) => [row[0], row[index]]), time);
    return { radius: column(1), weight: column(2), scale: column(3), bulge: column(4) };
  }

  // 中心から角度 a の方向に進み、最初に外海へ出るまでの距離(km)
  const coastCache = new Map();
  function coastDistance(center, a) {
    if (!coastCache.has(a)) {
      const { toLngLat } = projection(center);
      let r = 0;
      while (r < 150 && cell(...toLngLat(Math.cos(a) * (r + 0.5), Math.sin(a) * (r + 0.5))) & 128) r += 0.5;
      coastCache.set(a, r);
    }
    return coastCache.get(a);
  }

  function meltRing(story, { radius, weight, scale, bulge }) {
    const { center, bulgeProfile } = story.model;
    const { toKm } = projection(center);
    const { toLngLat } = projection(center);
    const circle = story.zones.circle.map(toKm);
    const roughness = 0.16 - 0.08 * weight;
    const steps = 360;
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const a = ((i % steps) / steps) * Math.PI * 2;
      const degrees = (a * 180) / Math.PI;
      const base = radius + bulge * interpolate(bulgeProfile, degrees);
      const r = ((1 - weight) * base + weight * scale * rayDistance(a, circle)) * (1 + roughness * wobble(a));
      const limited = Math.min(r, coastDistance(center, a));
      points.push(toLngLat(Math.cos(a) * limited, Math.sin(a) * limited));
    }
    return points;
  }

  window.MODEL = { buildEvents, countAt, meltShape, meltRing, ring, interpolate, projection, mulberry32 };
})();

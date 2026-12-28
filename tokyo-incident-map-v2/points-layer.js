/*
 * 数十万件の崩壊事象を描く MapLibre のカスタムレイヤ（WebGL2）。
 * 頂点は一度だけ転送し、表示する時刻はシェーダで判定するので、
 * スクロール中にデータを作り直さない。
 */
(function () {
  const VERTEX = `#version 300 es
  precision highp float;
  in vec2 a_position;
  in float a_time;
  in float a_kind;
  uniform mat4 u_matrix;
  uniform float u_time, u_window, u_zoom, u_old, u_clock, u_live, u_ratio, u_quiet, u_still;
  // 色は style.css の --data-* を app.js が渡す
  uniform vec3 u_severe, u_mid, u_minor, u_oneoff, u_anomaly, u_flash, u_trace;
  out vec4 v_color;

  void main() {
    float seed = fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453);
    float near = smoothstep(7.0, 10.0, u_zoom);
    float close = smoothstep(10.0, 13.5, u_zoom);
    float size;
    float alpha;
    vec3 color;

    if (a_kind > 5.5) {
      // 2015年の軽微な異常は、その年の間だけ表示する
      float age = u_time - a_time;
      if (age < 0.0 || age > 288000.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      size = (1.8 + 1.4 * near) * (1.0 + 0.25 * sin(u_clock * 2.0 + seed * 6.2831));
      alpha = 0.75 * (1.0 - smoothstep(100000.0, 288000.0, age));
      color = u_anomaly;
    } else if (a_kind > 4.5) {
      // 動きを止めているときは、一部の点を点いたままにする
      float blink = u_still > 0.5 ? step(0.7, seed) * 0.7 : pow(max(0.0, sin(u_clock * (0.7 + seed) + seed * 6.2831)), 24.0);
      size = (4.0 + 7.0 * near) * blink;
      alpha = blink * u_live;
      color = u_flash;
    } else {
      if (a_time > u_time) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float recent = u_window > 0.0 ? 1.0 - clamp((u_time - a_time) / u_window, 0.0, 1.0) : 0.0;
      if (a_kind > 3.5) {
        size = 2.6 + 1.5 * near + 5.0 * recent;
        alpha = mix(max(u_old, 0.6), 1.0, recent);
        color = u_oneoff;
      } else {
        float far = a_kind > 2.5 ? 2.2 : a_kind > 1.5 ? 1.7 : 1.2;
        float mid = a_kind > 2.5 ? 3.6 : a_kind > 1.5 ? 2.6 : 1.9;
        float big = a_kind > 2.5 ? 8.0 : a_kind > 1.5 ? 5.0 : 3.2;
        size = mix(mix(far, mid, near), big, close);
        size *= 1.0 + recent * (1.0 + 0.6 * sin(u_clock * 5.0 + seed * 6.2831));
        alpha = mix(u_old * (a_kind > 2.5 ? 0.95 : a_kind > 1.5 ? 0.8 : 0.62), 1.0, recent);
        color = a_kind > 2.5 ? u_severe : a_kind > 1.5 ? u_mid : u_minor;
        color = mix(color, u_flash, recent * 0.35);
        // 終息後は、過去の点を間引いて灰色の痕跡にする
        if (u_quiet > 0.5) {
          if (seed > 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          color = u_trace;
        }
      }
    }
    gl_Position = u_matrix * vec4(a_position, 0.0, 1.0);
    gl_PointSize = max(1.0, size * u_ratio);
    v_color = vec4(color * alpha, alpha);
  }`;

  const COLORS = ["severe", "mid", "minor", "oneoff", "anomaly", "flash", "trace"];

  const FRAGMENT = `#version 300 es
  precision mediump float;
  in vec4 v_color;
  out vec4 color;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float edge = 1.0 - smoothstep(0.34, 0.5, d);
    if (edge <= 0.0) discard;
    color = v_color * edge;
  }`;

  // events: model.js が返す配列 [東km, 北km, 時刻, 種類, ...]
  function create(events, center, projectionKm) {
    const origin = maplibregl.MercatorCoordinate.fromLngLat(center);
    const count = events.length / 4;
    const data = new Float32Array(events.length);
    for (let i = 0; i < count; i++) {
      const lngLat = projectionKm.toLngLat(events[i * 4], events[i * 4 + 1]);
      const mercator = maplibregl.MercatorCoordinate.fromLngLat(lngLat);
      // 中心からの差分で持つことで、拡大時の丸め誤差を抑える
      data[i * 4] = mercator.x - origin.x;
      data[i * 4 + 1] = mercator.y - origin.y;
      data[i * 4 + 2] = events[i * 4 + 2];
      data[i * 4 + 3] = events[i * 4 + 3];
    }

    const state = { time: -1e9, window: 0, old: 1, live: 0, quiet: 0, still: 0, colors: {} };
    let map, program, buffer, vao, uniforms;

    return {
      id: "collapse-events",
      type: "custom",
      state,
      onAdd(instance, gl) {
        map = instance;
        const compile = (type, source) => {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
          return shader;
        };
        program = gl.createProgram();
        gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(program));

        vao = gl.createVertexArray();
        buffer = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        [["a_position", 2, 0], ["a_time", 1, 8], ["a_kind", 1, 12]].forEach(([name, size, offset]) => {
          const location = gl.getAttribLocation(program, name);
          gl.enableVertexAttribArray(location);
          gl.vertexAttribPointer(location, size, gl.FLOAT, false, 16, offset);
        });
        gl.bindVertexArray(null);

        uniforms = {};
        ["matrix", "time", "window", "zoom", "old", "clock", "live", "ratio", "quiet", "still", ...COLORS].forEach((name) => {
          uniforms[name] = gl.getUniformLocation(program, `u_${name}`);
        });
      },
      render(gl, args) {
        const m = Array.from(args.defaultProjectionData.mainMatrix);
        for (let row = 0; row < 4; row++) m[12 + row] += m[row] * origin.x + m[4 + row] * origin.y;

        gl.useProgram(program);
        gl.uniformMatrix4fv(uniforms.matrix, false, new Float32Array(m));
        gl.uniform1f(uniforms.time, state.time);
        gl.uniform1f(uniforms.window, state.window);
        gl.uniform1f(uniforms.old, state.old);
        gl.uniform1f(uniforms.live, state.live);
        gl.uniform1f(uniforms.quiet, state.quiet);
        gl.uniform1f(uniforms.zoom, map.getZoom());
        gl.uniform1f(uniforms.still, state.still);
        gl.uniform1f(uniforms.clock, state.still ? 0 : (performance.now() / 1000) % 1000);
        COLORS.forEach((name) => gl.uniform3fv(uniforms[name], state.colors[name] || [1, 0.4, 0.4]));
        gl.uniform1f(uniforms.ratio, window.devicePixelRatio || 1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.bindVertexArray(null);
      },
    };
  }

  window.PointsLayer = { create };
})();

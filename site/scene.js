/* The whole Bible as a scroll: one point per verse, one column per chapter.
   Every layout lives in one shader function, so points and threads move together. */
const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uData;   // s along the scroll, y in the column, refrain x, refrain y
uniform mat4 uView;
uniform vec4 uRegion;      // scale.xy, offset.xy in clip space
uniform vec2 uPx;          // one css pixel in clip space
uniform float uUnroll, uGather, uLength, uGap, uTime, uShift;
const float PI = 3.14159265;
const float STRETCH = 1.9;
vec4 info(int i) { return texelFetch(uData, ivec2(i & 255, i >> 8), 0); }
// The part before the roll lies flat; the rest is still wound up beside it.
vec3 rolled(float s, float y) {
  y *= mix(1.0, STRETCH, uUnroll);
  float flatTo = uUnroll * uLength;
  if (s <= flatTo) return vec3(s - uShift, y, 0.0);
  float left = uLength - flatTo, inner = uLength - s;
  float outerR = sqrt(uGap * left / PI), r = sqrt(uGap * inner / PI);
  float turn = 2.0 * PI * (outerR - r) / uGap;
  return vec3(flatTo - uShift + r * sin(turn), y, r * cos(turn) - outerR);
}
vec3 place(int i) {
  vec4 d = info(i);
  float g = clamp(uGather * 1.6 - fract(float(i) * 0.61803) * 0.6, 0.0, 1.0);
  g = g * g * (3.0 - 2.0 * g);
  return mix(rolled(d.x, d.y), vec3(d.zw, 0.0), d.z < -9000.0 ? 0.0 : g);
}
vec4 project(vec3 p) {
  vec4 c = uView * vec4(p, 1.0);
  c.xy = c.xy * uRegion.xy + uRegion.zw * c.w;
  return c;
}`;

const POINT_VS = COMMON + `
in vec4 aTrait;            // greek, how linked, in a pair, refrain
uniform float uFocus, uDim, uDpr, uLit, uExpose;
uniform vec2 uChosen;
out vec3 vColor; out float vAlpha;
void main() {
  int i = gl_VertexID;
  vec3 p = place(i);
  gl_Position = project(p);
  float depth = clamp(420.0 / gl_Position.w, 0.35, 2.6);
  bool chosen = float(i) == uChosen.x || float(i) == uChosen.y;
  bool member = aTrait.z > 0.5;
  bool focused = uFocus < 0.0 || abs(aTrait.w - uFocus) < 0.5;
  vColor = aTrait.x > 0.5 ? vec3(0.48, 0.68, 1.0) : vec3(1.0, 0.78, 0.45);
  float size = mix(1.15, 1.7, uUnroll) + aTrait.y * 1.7;
  float base = mix(0.26, 0.5, uUnroll) + aTrait.y * 0.6;
  float quiet = mix(base, base * 0.22, uDim) * mix(1.0, 0.12, uGather);
  float loud = focused ? 0.95 : 0.12;
  vAlpha = member ? mix(base, loud, uLit) : quiet;
  if (member) size = mix(size, focused ? 2.5 : 1.4, uLit);
  if (chosen) { size = 9.0; vAlpha = 1.0; vColor = vec3(1.0, 0.93, 0.86); depth = 1.0; }
  if (!chosen) vAlpha *= uExpose;
  gl_PointSize = max(1.0, size * depth * uDpr * 1.5);
}`;
const POINT_FS = `#version 300 es
precision highp float;
in vec3 vColor; in float vAlpha; out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.25, d) * vAlpha;
  color = vec4(vColor * a, a);
}`;

const LINK = `
uniform float uArc;
vec3 along(int a, int b, float t, vec2 centre) {
  vec3 A = place(a), B = place(b);
  float lift = sin(PI * t);
  vec3 bow = mix(A, B, t);
  bow.y += lift * uArc * min(distance(A.xz, B.xz) * 0.27, 330.0) * smoothstep(0.0, 0.9, uUnroll);
  vec3 M = vec3(centre, 0.0);
  vec3 bent = mix(mix(A, M, t), mix(M, B, t), t);
  return mix(bow, bent, uGather * uGather);
}`;
// Known links are only ever seen on the unrolled strip and never move, so they are
// drawn once into a picture of their own. After that, a frame only has to fade it.
const KNOWN_VS = `#version 300 es
precision highp float;
uniform mat4 uView;
uniform vec4 uRegion;
uniform float uShift, uAlpha;
in vec3 aLink;             // x, y, tint
out vec4 vColor;
void main() {
  vec4 c = uView * vec4(aLink.x - uShift, aLink.y, 0.0, 1.0);
  c.xy = c.xy * uRegion.xy + uRegion.zw * c.w;
  gl_Position = c;
  vec3 tint = aLink.z > 1.5 ? vec3(0.36, 0.56, 1.0) : (aLink.z > 0.5 ? vec3(0.86, 0.66, 0.95) : vec3(1.0, 0.7, 0.34));
  vColor = vec4(tint * uAlpha, uAlpha);
}`;
const SHEET_VS = `#version 300 es
in vec2 aCorner; out vec2 vAt;
void main() { vAt = aCorner; gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }`;
const SHEET_FS = `#version 300 es
precision highp float;
uniform sampler2D uSheet; uniform float uFade;
in vec2 vAt; out vec4 color;
void main() { color = texture(uSheet, vAt) * uFade; }`;
const FLAT_FS = `#version 300 es
precision highp float;
in vec4 vColor; out vec4 color;
void main() { color = vColor; }`;
const PAIR_VS = COMMON + LINK + `
in vec4 aPair;             // verse, verse, refrain, stray; for bridges: verse, verse, set, listed
uniform vec2 uCentres[11];
uniform float uBridge, uAlpha, uSteps, uFocus, uChosenPair, uOnly, uExpose;
out vec4 vColor; out float vSide, vT, vSeed; flat out float vChosen;
void main() {
  float t = float(gl_VertexID >> 1) / uSteps, side = float(gl_VertexID & 1) * 2.0 - 1.0;
  bool bridge = uBridge > 0.5;
  vec2 centre = uCentres[int(aPair.z)];
  int a = int(aPair.x), b = int(aPair.y);
  vec4 p = project(along(a, b, t, centre)), q = project(along(a, b, t + 0.012, centre));
  vec2 dir = (q.xy / q.w - p.xy / p.w) / uPx;
  vec2 n = normalize(vec2(-dir.y, dir.x) + 1e-6);
  bool chosen = float(gl_InstanceID) == uChosenPair;
  bool on = uFocus < 0.0 || abs(aPair.z - uFocus) < 0.5;
  float width = chosen ? 3.4 : 1.35;
  p.xy += n * side * width * uPx * p.w;
  gl_Position = p;
  float alpha = on ? (bridge ? 0.45 : 0.30) : (bridge ? 0.0 : 0.018);
  alpha *= mix(1.0, aPair.w > 0.5 && !bridge ? 0.12 : 1.0, uGather);
  if (uChosenPair >= 0.0 && !chosen) alpha *= uOnly;
  alpha *= uExpose;
  if (chosen) alpha = 1.0;
  vec3 tint = bridge && aPair.w > 0.5 ? vec3(0.72, 0.5, 0.95) : vec3(1.0, 0.31, 0.2);
  vColor = vec4(chosen ? vec3(1.0, 0.62, 0.45) : tint, alpha * uAlpha);
  vSide = side; vT = t; vSeed = fract(float(gl_InstanceID) * 0.754877); vChosen = chosen ? 1.0 : 0.0;
}`;
const PAIR_FS = `#version 300 es
precision highp float;
uniform float uTime;
in vec4 vColor; in float vSide, vT, vSeed; flat in float vChosen; out vec4 color;
void main() {
  float edge = 1.0 - smoothstep(0.35, 1.0, abs(vSide));
  float wave = fract(vT - uTime * (0.10 + vSeed * 0.06) - vSeed);
  float pulse = exp(-pow((wave - 0.5) * 16.0, 2.0));
  float a = vColor.a * edge * (1.0 + pulse * mix(1.6, 0.5, vChosen));
  color = vec4(mix(vColor.rgb, vec3(1.0, 0.85, 0.7), pulse * 0.55) * a, a);
}`;

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export class Scene {
  static GAP = 9;

  constructor(canvas, { books, degree, known, pairs, categories, bridges }) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.state = { unroll: 0, known: 0, pairs: 0, bridges: 0, gather: 0, focus: -1, set: -1, dim: 0, tilt: 1 };
    this.region = { x: 0, y: 0, w: 1, h: 1 };
    this.chosenPair = -1; this.chosenBridge = -1; this.only = 0.25; this.time = 0; this.quality = 1;
    this.clock = 0; this.frames = 0; this.before = 0; this.tries = 0;
    this.pairs = pairs; this.bridges = bridges;

    // Columns: one per chapter, centred, so the unrolled scroll reads as a waveform.
    const n = degree.length, data = this.data = new Float32Array(256 * Math.ceil(n / 256) * 4);
    const trait = new Float32Array(n * 4);
    let i = 0, column = 0; this.greekFrom = n;
    books.forEach(([, , chapters], book) => {
      if (book === 39) this.greekFrom = i;
      for (const chapter of chapters) {
        const count = Array.isArray(chapter) ? chapter.length : chapter;
        for (let row = 0; row < count; row++, i++) {
          data[i * 4] = column; data[i * 4 + 1] = ((count - 1) / 2 - row) * 1.55; data[i * 4 + 2] = -9999;
          trait[i * 4] = book >= 39 ? 1 : 0;
          trait[i * 4 + 1] = Math.min(1, Math.sqrt(degree[i] / 110));
          trait[i * 4 + 3] = -1;
        }
        column++;
      }
    });
    this.count = n; this.length = column;

    // Refrains: each verse joins the group it appears in most often.
    const votes = new Map();
    for (const [a, b, , , c] of pairs) for (const v of [a, b]) {
      if (!votes.has(v)) votes.set(v, new Uint16Array(categories.length));
      votes.get(v)[c]++;
    }
    const groups = categories.map(() => []);
    for (const [v, tally] of votes) {
      const home = tally.indexOf(Math.max(...tally));
      groups[home].push(v); trait[v * 4 + 2] = 1; trait[v * 4 + 3] = home;
    }
    this.members = [...votes.keys()];
    this.centres = pack(groups.map((g) => 20 + Math.sqrt(g.length) * 8));
    groups.forEach((group, g) => {
      const { x, y, r } = this.centres[g];
      group.sort((a, b) => a - b).forEach((v, k) => {
        const turn = Math.PI / 2 - (k / group.length) * Math.PI * 2;
        data[v * 4 + 2] = x + Math.cos(turn) * r * 0.86; data[v * 4 + 3] = y + Math.sin(turn) * r * 0.86;
      });
    });
    this.home = (v) => trait[v * 4 + 3];

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, data.length / 1024, 0, gl.RGBA, gl.FLOAT, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);

    this.points = this.program(POINT_VS, POINT_FS, 'aTrait', trait, 4, 0);
    this.lines = this.program(KNOWN_VS, FLAT_FS, 'aLink', this.arcs(known, data), 3, 0);
    this.sheet = this.program(SHEET_VS, SHEET_FS, 'aCorner', new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2, 0);
    this.layer = { texture: gl.createTexture(), buffer: gl.createFramebuffer(), key: '' };
    this.smoothLight = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    const flat = new Float32Array(pairs.length * 4);
    pairs.forEach(([a, b, , , c], k) => flat.set([a, b, c, this.home(a) === c && this.home(b) === c ? 0 : 1], k * 4));
    this.ribbons = this.program(PAIR_VS, PAIR_FS, 'aPair', flat, 4, 1);
    this.spans = this.program(PAIR_VS, PAIR_FS, 'aPair', new Float32Array(bridges.flat()), 4, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.resize();
  }

  // Every known link as short straight pieces. Short links need fewer to look round.
  arcs(known, data) {
    const out = [], split = data[this.greekFrom * 4];
    for (let k = 0; k < known.length; k += 2) {
      const [x0, y0, x1, y1] = [known[k], known[k + 1]].flatMap((v) => [data[v * 4], data[v * 4 + 1] * 1.9]);
      const span = Math.abs(x0 - x1), steps = span < 30 ? 5 : span < 220 ? 12 : 24, lift = Math.min(span * 0.27, 330);
      const tint = (x0 >= split) + (x1 >= split);
      let from = [x0, y0];
      for (let step = 1; step <= steps; step++) {
        const t = step / steps, to = [lerp(x0, x1, t), lerp(y0, y1, t) + Math.sin(Math.PI * t) * lift];
        out.push(...from, tint, ...to, tint); from = to;
      }
    }
    this.lineCount = out.length / 3;
    return new Float32Array(out);
  }

  drawKnown(fade) {
    const gl = this.gl, { layer, lines, sheet } = this, w = this.canvas.width, h = this.canvas.height;
    const key = [w, h, this.shift, ...this.matrix, ...this.clip].map((v) => v.toFixed(3)).join();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, layer.texture);
    if (key !== layer.key) {
      layer.key = key;
      if (layer.w !== w || layer.h !== h) {
        if (this.smoothLight) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
        Object.assign(layer, { w, h });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer.texture, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(lines.p); gl.bindVertexArray(lines.vao);
      gl.uniformMatrix4fv(lines.u.uView, false, this.matrix); gl.uniform4f(lines.u.uRegion, ...this.clip);
      gl.uniform1f(lines.u.uShift, this.shift);
      gl.uniform1f(lines.u.uAlpha, 0.024 * Math.min(1.6, Math.max(0.4, this.region.w / 1000)) / (this.quality < 1 ? 0.6 : 1));
      gl.drawArrays(gl.LINES, 0, this.lineCount);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.useProgram(sheet.p); gl.bindVertexArray(sheet.vao);
    gl.uniform1i(sheet.u.uSheet, 1); gl.uniform1f(sheet.u.uFade, fade);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0);
  }

  program(vs, fs, attribute, values, size, divisor) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
    const at = gl.getAttribLocation(p, attribute);
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(at, divisor);
    const u = {};
    for (let k = 0; k < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); k++) {
      const { name } = gl.getActiveUniform(p, k); u[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, vao, u };
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75) * this.quality;
    this.width = this.canvas.clientWidth; this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * this.dpr); this.canvas.height = Math.round(this.height * this.dpr);
  }

  // Frame whatever is on stage: the roll, the strip, or the refrains.
  camera() {
    const { unroll, gather, tilt } = this.state, L = this.length;
    const left = L * (1 - unroll), R = Math.sqrt(Scene.GAP * left / Math.PI), flat = L * unroll;
    const g = smooth(gather), flatness = smooth(unroll * 1.15);
    const wide = lerp(flat * 1.03 + 2.3 * R, this.centres.wide * 1.03, g);
    const tall = lerp(lerp(2.35 * R, this.tall || 640, flatness), this.centres.tall * 1.02, g);
    const aspect = this.region.w / Math.max(1, this.region.h), fov = 0.55;
    const need = Math.max(tall, wide / aspect) / 2 / Math.tan(fov / 2);
    const yaw = this.time * 0.05;
    const pitch = lerp(0.92, 0, Math.max(flatness, g)) * tilt;
    // Orbit only while rolled; the angle unwinds to face the strip as it opens.
    let angle = ((yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    angle *= 1 - Math.max(smooth(unroll * 3), g);
    const target = [0, lerp(0, this.lookY || 0, flatness * (1 - g)), lerp(-R, 0, Math.max(flatness, g))];
    this.shift = lerp(flat * 0.5 + (unroll < 1 ? R * 0.35 * smooth(unroll * 6) : 0), L / 2, g);
    const d = need + (1 - flatness) * R;
    const eye = [target[0] + d * Math.cos(pitch) * Math.sin(angle), target[1] + d * Math.sin(pitch), target[2] + d * Math.cos(pitch) * Math.cos(angle)];
    return multiply(perspective(fov, aspect, d * 0.05, d * 4 + 900), lookAt(eye, target));
  }

  common(program) {
    const gl = this.gl, { u } = program, s = this.state;
    gl.useProgram(program.p); gl.bindVertexArray(program.vao);
    gl.uniform1i(u.uData, 0); gl.uniformMatrix4fv(u.uView, false, this.matrix);
    gl.uniform4f(u.uRegion, ...this.clip); gl.uniform2f(u.uPx, 2 / this.width, 2 / this.height);
    gl.uniform1f(u.uUnroll, s.unroll); gl.uniform1f(u.uGather, s.gather); gl.uniform1f(u.uLength, this.length);
    // A small drawing packs the same light into fewer pixels. Its width can be limited by its height.
    const wide = Math.min(this.region.w, this.region.h * 1225 / (this.tall || 640));
    if (u.uExpose) gl.uniform1f(u.uExpose, Math.min(1, Math.max(0.36, wide / 900)));
    gl.uniform1f(u.uGap, Scene.GAP); gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uShift, this.shift);
    return u;
  }

  // Every 40 frames, see whether the machine keeps up, and draw fewer pixels if it doesn't. Where that
  // is no help, the browser is holding frames back to save power, so go back to full sharpness.
  keepUp(took) {
    this.clock += took; this.frames += 1;
    if (this.fixed || this.frames < 40) return;
    const pace = this.clock / this.frames;
    this.clock = this.frames = 0;
    if (pace < 0.034) return;
    if (this.before && pace > this.before * 0.9) {
      this.quality = 1; this.before = 0; this.tries += 1;
      this.fixed = this.tries > 1;
    } else if (this.quality > 0.55) { this.before = pace; this.quality -= 0.2; } else return;
    this.resize();
  }

  /* `dt` moves the animation on. `took` is how long the last frame really took. */
  draw(dt, took = dt) {
    const gl = this.gl, s = this.state, r = this.region;
    this.keepUp(took);  // First, because a new size wipes the canvas.
    this.time += dt;
    this.matrix = this.camera();
    this.clip = [r.w / this.width, r.h / this.height, (2 * r.x + r.w) / this.width - 1, 1 - (2 * r.y + r.h) / this.height];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.039, 0.039, 0.063, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    const fade = s.known * Math.max(0, 1 - s.gather * 4) * smooth((s.unroll - 0.9) * 10);
    if (fade > 0.004) this.drawKnown(fade);
    if (s.pairs > 0.005) this.threads(this.ribbons, this.pairs.length, s.pairs, s.focus, this.chosenPair, 0);
    if (s.bridges > 0.005) this.threads(this.spans, this.bridges.length, s.bridges, s.set, this.chosenBridge, 1);
    const u = this.common(this.points), chosen = this.chosen;
    gl.uniform1f(u.uFocus, s.focus); gl.uniform1f(u.uDim, s.dim); gl.uniform1f(u.uDpr, this.dpr); gl.uniform1f(u.uLit, s.pairs);
    gl.uniform2f(u.uChosen, chosen ? chosen[0] : -1, chosen ? chosen[1] : -1);
    gl.drawArrays(gl.POINTS, 0, this.count);
  }

  threads(program, count, alpha, focus, chosen, bridge) {
    const gl = this.gl, u = this.common(program), steps = bridge ? 48 : 26;
    gl.uniform1f(u.uArc, -1); gl.uniform1f(u.uSteps, steps); gl.uniform1f(u.uAlpha, alpha); gl.uniform1f(u.uBridge, bridge);
    gl.uniform1f(u.uFocus, focus); gl.uniform1f(u.uChosenPair, chosen); gl.uniform1f(u.uOnly, this.only);
    gl.uniform2fv(u.uCentres, this.centres.flatMap((c) => [c.x, c.y]));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (steps + 1) * 2, count);
  }

  get chosen() { return this.pairs[this.chosenPair] || this.bridges[this.chosenBridge]; }

  // Where a verse sits on screen, for labels and for picking.
  locate(v) {
    const s = this.state, d = this.data, L = this.length, x = d[v * 4], y = d[v * 4 + 1] * lerp(1, 1.9, s.unroll), flat = s.unroll * L;
    let p;
    if (x <= flat) p = [x - this.shift, y, 0];
    else {
      const R = Math.sqrt(Scene.GAP * (L - flat) / Math.PI), r = Math.sqrt(Scene.GAP * (L - x) / Math.PI), t = 2 * Math.PI * (R - r) / Scene.GAP;
      p = [flat - this.shift + r * Math.sin(t), y, r * Math.cos(t) - R];
    }
    if (d[v * 4 + 2] > -9000) {
      const g = smooth(s.gather * 1.6 - ((v * 0.61803) % 1) * 0.6);
      p = [lerp(p[0], d[v * 4 + 2], g), lerp(p[1], d[v * 4 + 3], g), lerp(p[2], 0, g)];
    }
    return this.screen(p);
  }

  screen([x, y, z]) {
    const m = this.matrix, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w * this.clip[0] + this.clip[2];
    const cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * this.clip[1] + this.clip[3];
    return [(cx + 1) / 2 * this.width, (1 - cy) / 2 * this.height];
  }

  nearest(px, py, reach = 16, among = this.members) {
    let best = -1, score = reach * reach;
    for (const v of among) {
      const [x, y] = this.locate(v), d = (x - px) ** 2 + (y - py) ** 2;
      if (d < score) { score = d; best = v; }
    }
    return best;
  }
}

// Settle circles against each other around the middle.
function pack(radii) {
  const c = radii.map((r, i) => ({ r, x: Math.cos(i * 2.4) * (60 + i * 38), y: Math.sin(i * 2.4) * (60 + i * 34) }));
  // Each name hangs below its circle, about this wide and tall. Keep other circles off it.
  const clear = (named, other) => {
    const y = named.y - named.r - 22, nx = Math.max(-104, Math.min(104, other.x - named.x)), ny = Math.max(-20, Math.min(20, other.y - y));
    const dx = other.x - named.x - nx, dy = other.y - y - ny, d = Math.hypot(dx, dy) || 1, over = (other.r + 8 - d) / 2;
    if (over > 0) { other.x += dx / d * over; other.y += dy / d * over; named.x -= dx / d * over; named.y -= dy / d * over; }
  };
  for (let round = 0; round < 900; round++) {
    for (const a of c) { a.x *= 0.992; a.y *= 0.988; }
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
      const a = c[i], b = c[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, over = (a.r + b.r + 58 - d) / 2;
      if (over > 0) { a.x -= dx / d * over; a.y -= dy / d * over; b.x += dx / d * over; b.y += dy / d * over; }
      for (const [one, two] of [[a, b], [b, a]]) clear(one, two);
    }
  }
  const box = (k) => [Math.min(...c.map((o) => o[k] - o.r)) - (k === 'y' ? 42 : 0), Math.max(...c.map((o) => o[k] + o.r))];
  const [x0, x1] = box('x'), [y0, y1] = box('y');
  for (const o of c) { o.x -= (x0 + x1) / 2; o.y -= (y0 + y1) / 2; }
  c.wide = x1 - x0; c.tall = y1 - y0;
  return c;
}
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), n = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * n, -1, 0, 0, 2 * far * near * n, 0];
}
function lookAt(e, t) {
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = norm(e.map((a, i) => a - t[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
}
function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

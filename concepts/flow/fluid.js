/* FLOW — a compact GPU Navier–Stokes solver (WebGL2).
   Stable-fluids scheme: semi-Lagrangian advection, vorticity confinement,
   buoyancy from a two-channel "temperature" dye (R = cool supply, G = warm return),
   divergence, Jacobi pressure solve with solid obstacles, gradient subtraction.
   The obstacle field is typography drawn from the live DOM, so the air wraps the letters. */

const VS = `#version 300 es
precision highp float;
in vec2 aPos;
uniform vec2 texel;
out vec2 vUv, vL, vR, vT, vB;
void main(){
  vUv = aPos * 0.5 + 0.5;
  vL = vUv - vec2(texel.x, 0.0); vR = vUv + vec2(texel.x, 0.0);
  vT = vUv + vec2(0.0, texel.y); vB = vUv - vec2(0.0, texel.y);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 o;
`;

const FS = {
  copyScale: HEAD + `uniform sampler2D uSrc; uniform float scale;
    void main(){ o = texture(uSrc, vUv) * scale; }`,

  splat: HEAD + `uniform sampler2D uTarget, uObs; uniform vec2 point; uniform vec3 color;
    uniform float radius, aspect;
    void main(){
      vec2 p = vUv - point; p.x *= aspect;
      vec3 s = exp(-dot(p, p) / radius) * color;
      float solid = smoothstep(0.35, 0.65, texture(uObs, vUv).r);
      o = vec4((texture(uTarget, vUv).rgb + s) * (1.0 - solid), 1.0);
    }`,

  advect: HEAD + `uniform sampler2D uVel, uSrc, uObs; uniform vec2 velTexel; uniform float dt, dissipation;
    void main(){
      vec2 coord = vUv - dt * texture(uVel, vUv).xy * velTexel;
      vec4 r = texture(uSrc, coord) / (1.0 + dissipation * dt);
      float solid = smoothstep(0.35, 0.65, texture(uObs, vUv).r);
      o = vec4(r.rgb * (1.0 - solid), 1.0);
    }`,

  curl: HEAD + `uniform sampler2D uVel;
    void main(){
      float L = texture(uVel, vL).y, R = texture(uVel, vR).y;
      float T = texture(uVel, vT).x, B = texture(uVel, vB).x;
      o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
    }`,

  // vorticity confinement + thermal buoyancy (warm rises, cool sinks)
  force: HEAD + `uniform sampler2D uVel, uCurl, uDye; uniform float curlStrength, buoyancy, dt;
    void main(){
      float L = texture(uCurl, vL).x, R = texture(uCurl, vR).x;
      float T = texture(uCurl, vT).x, B = texture(uCurl, vB).x;
      float C = texture(uCurl, vUv).x;
      vec2 f = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      f /= length(f) + 1e-4;
      f *= curlStrength * C; f.y *= -1.0;
      vec3 d = texture(uDye, vUv).rgb;
      vec2 v = texture(uVel, vUv).xy + f * dt;
      v.y += dt * buoyancy * (d.g - 0.7 * d.r);
      o = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
    }`,

  divergence: HEAD + `uniform sampler2D uVel;
    void main(){
      vec2 C = texture(uVel, vUv).xy;
      float L = texture(uVel, vL).x, R = texture(uVel, vR).x;
      float T = texture(uVel, vT).y, B = texture(uVel, vB).y;
      if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x;
      if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
      o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,

  // Jacobi iteration; pressure inside solids mirrors the fluid cell (Neumann boundary)
  pressure: HEAD + `uniform sampler2D uP, uDiv, uObs;
    void main(){
      float C = texture(uP, vUv).x;
      float L = texture(uP, vL).x, R = texture(uP, vR).x, T = texture(uP, vT).x, B = texture(uP, vB).x;
      if (texture(uObs, vL).r > 0.5) L = C; if (texture(uObs, vR).r > 0.5) R = C;
      if (texture(uObs, vT).r > 0.5) T = C; if (texture(uObs, vB).r > 0.5) B = C;
      float div = texture(uDiv, vUv).x;
      o = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
    }`,

  gradient: HEAD + `uniform sampler2D uP, uVel, uObs;
    void main(){
      float C = texture(uP, vUv).x;
      float L = texture(uP, vL).x, R = texture(uP, vR).x, T = texture(uP, vT).x, B = texture(uP, vB).x;
      if (texture(uObs, vL).r > 0.5) L = C; if (texture(uObs, vR).r > 0.5) R = C;
      if (texture(uObs, vT).r > 0.5) T = C; if (texture(uObs, vB).r > 0.5) B = C;
      vec2 v = texture(uVel, vUv).xy - vec2(R - L, T - B);
      float solid = smoothstep(0.35, 0.65, texture(uObs, vUv).r);
      o = vec4(v * (1.0 - solid), 0.0, 1.0);
    }`,

  display: HEAD + `uniform sampler2D uDye, uText; uniform vec2 res; uniform float time, grid, inkGlow;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 tone(vec3 d){
      vec3 cool = vec3(0.18, 0.62, 1.35);
      vec3 warm = vec3(1.00, 0.42, 0.12);
      vec3 c = cool * d.r + warm * d.g + vec3(1.0, 0.95, 0.9) * min(d.r, d.g) * 0.35;
      c = c * c * 1.6 + c * 0.55;            // keep thin wisps dark, cores luminous
      return 1.0 - exp(-c * 1.5);
    }
    void main(){
      vec2 px = vUv * res;
      vec3 bg = vec3(0.027, 0.031, 0.037);
      // faint drawing grid: 8 mm-ish minor, major every 5
      vec2 g = abs(fract(px / grid - 0.5) - 0.5) * grid;
      vec2 G = abs(fract(px / (grid * 5.0) - 0.5) - 0.5) * grid * 5.0;
      float line = max(1.0 - min(g.x, g.y), 0.0) * 0.022 + max(1.0 - min(G.x, G.y), 0.0) * 0.045;
      vec2 q = vUv - 0.5; float vig = 1.0 - dot(q, q) * 0.9;
      bg = (bg + line) * vig;
      vec3 d = texture(uDye, vUv).rgb;
      vec3 col = bg + tone(d);
      // letters: ivory ink that picks up the colour of the air brushing past
      float t = texture(uText, vUv).a;
      if (t > 0.0) {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.7853982;
          acc += texture(uDye, vUv + vec2(cos(a), sin(a)) * 18.0 / res).rgb;
        }
        vec3 glow = tone(acc / 8.0);
        vec3 ivory = vec3(0.96, 0.94, 0.90);
        float amt = clamp(dot(glow, vec3(0.6)), 0.0, 1.0) * 0.55 * inkGlow;
        vec3 ink = mix(ivory, ivory * 0.55 + glow * 0.75, amt);
        col = mix(col, ink, t);
      }
      col += (hash(px + time) - 0.5) / 255.0;
      o = vec4(col, 1.0);
    }`,
};

export function createFluid(canvas, opts = {}) {
  const o = Object.assign({
    simRes: 128, dyeRes: 512, iterations: 20, dpr: Math.min(window.devicePixelRatio || 1, 2),
    curl: 26, buoyancy: 9, velDiss: 0.3, dyeDiss: 0.95, splatRadius: 0.0022,
    textEls: [], dilate: 0.05, ambient: null, inkGlow: 1,
  }, opts);

  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl2');
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('EXT_color_buffer_half_float');

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const vs = shader(gl.VERTEX_SHADER, VS);
  const P = {};
  for (const k in FS) {
    const p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS[k]));
    gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    P[k] = { p, u };
  }

  function fbo(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo incomplete');
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h, tx: 1 / w, ty: 1 / h };
  }
  function dbl(w, h) {
    const a = fbo(w, h), b = fbo(w, h);
    return { get read() { return this._r; }, get write() { return this._w; }, _r: a, _w: b,
      swap() { const t = this._r; this._r = this._w; this._w = t; }, w, h, tx: 1 / w, ty: 1 / h };
  }
  function texFromCanvas(tex, c) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  function tex2D() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  }

  const obsTex = tex2D(), textTex = tex2D();
  const obsCanvas = document.createElement('canvas');
  const textCanvas = document.createElement('canvas');
  let vel, dye, div, curl, pres, W = 0, H = 0, cssW = 0, cssH = 0;

  function res(base) {
    const ar = W / H;
    return ar >= 1 ? [Math.round(base * ar), base] : [base, Math.round(base / ar)];
  }

  function drawText() {
    const rect = canvas.getBoundingClientRect();
    const [ow, oh] = res(Math.min(o.dyeRes, 384));
    obsCanvas.width = ow; obsCanvas.height = oh;
    textCanvas.width = W; textCanvas.height = H;
    const oc = obsCanvas.getContext('2d'), tc = textCanvas.getContext('2d');
    oc.fillStyle = '#000'; oc.fillRect(0, 0, ow, oh);
    tc.clearRect(0, 0, W, H);
    for (const el of o.textEls) {
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      const font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      const ls = parseFloat(cs.letterSpacing) || 0;
      const text = el.textContent.trim();
      for (const r of el.getClientRects()) {
        const x = r.left - rect.left + (parseFloat(cs.paddingLeft) || 0), y = r.top - rect.top;
        for (const [ctx, sx, sy] of [[oc, ow / cssW, oh / cssH], [tc, W / cssW, H / cssH]]) {
          ctx.save(); ctx.scale(sx, sy);
          ctx.font = font; ctx.textBaseline = 'alphabetic';
          if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
          const m = ctx.measureText(text);
          const asc = m.fontBoundingBoxAscent ?? size * 0.9;
          const desc = m.fontBoundingBoxDescent ?? size * 0.25;
          const base = y + (r.height - (asc + desc)) / 2 + asc;
          ctx.fillStyle = '#fff';
          ctx.fillText(text, x, base);
          if (ctx === oc) { ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.lineWidth = size * o.dilate; ctx.strokeText(text, x, base); }
          ctx.restore();
        }
      }
    }
    texFromCanvas(obsTex, obsCanvas);
    texFromCanvas(textTex, textCanvas);
  }

  function resize(force) {
    const r = canvas.getBoundingClientRect();
    const nw = Math.max(2, Math.round(r.width * o.dpr)), nh = Math.max(2, Math.round(r.height * o.dpr));
    if (!force && nw === W && Math.abs(nh - H) < 140 * o.dpr) { return false; }
    cssW = r.width; cssH = r.height; W = canvas.width = nw; H = canvas.height = nh;
    const [sw, sh] = res(o.simRes), [dw, dh] = res(o.dyeRes);
    vel = dbl(sw, sh); pres = dbl(sw, sh); div = fbo(sw, sh); curl = fbo(sw, sh); dye = dbl(dw, dh);
    drawText();
    return true;
  }

  function use(name) { gl.useProgram(P[name].p); return P[name].u; }
  function bindTex(u, unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u, unit); }
  function blit(target) {
    if (target) { gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb); gl.viewport(0, 0, target.w, target.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function splat(x, y, dx, dy, color, radius) {
    let u = use('splat');
    gl.uniform1f(u.aspect, W / H);
    gl.uniform2f(u.point, x, y);
    gl.uniform1f(u.radius, (radius || 1) * o.splatRadius * (W > H ? 1 : 1.6));
    bindTex(u.uObs, 1, obsTex);
    gl.uniform3f(u.color, dx, dy, 0);
    bindTex(u.uTarget, 0, vel.read.tex); blit(vel.write); vel.swap();
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    bindTex(u.uTarget, 0, dye.read.tex); blit(dye.write); dye.swap();
  }

  function step(dt) {
    let u = use('curl');
    gl.uniform2f(u.texel, vel.tx, vel.ty);
    bindTex(u.uVel, 0, vel.read.tex); blit(curl);

    u = use('force');
    gl.uniform2f(u.texel, vel.tx, vel.ty);
    bindTex(u.uVel, 0, vel.read.tex); bindTex(u.uCurl, 1, curl.tex); bindTex(u.uDye, 2, dye.read.tex);
    gl.uniform1f(u.curlStrength, o.curl); gl.uniform1f(u.buoyancy, o.buoyancy); gl.uniform1f(u.dt, dt);
    blit(vel.write); vel.swap();

    u = use('divergence');
    gl.uniform2f(u.texel, vel.tx, vel.ty);
    bindTex(u.uVel, 0, vel.read.tex); blit(div);

    u = use('copyScale');
    bindTex(u.uSrc, 0, pres.read.tex); gl.uniform1f(u.scale, 0.8); blit(pres.write); pres.swap();

    u = use('pressure');
    gl.uniform2f(u.texel, vel.tx, vel.ty);
    bindTex(u.uDiv, 1, div.tex); bindTex(u.uObs, 2, obsTex);
    for (let i = 0; i < o.iterations; i++) { bindTex(u.uP, 0, pres.read.tex); blit(pres.write); pres.swap(); }

    u = use('gradient');
    gl.uniform2f(u.texel, vel.tx, vel.ty);
    bindTex(u.uP, 0, pres.read.tex); bindTex(u.uVel, 1, vel.read.tex); bindTex(u.uObs, 2, obsTex);
    blit(vel.write); vel.swap();

    u = use('advect');
    gl.uniform2f(u.velTexel, vel.tx, vel.ty); gl.uniform1f(u.dt, dt); bindTex(u.uObs, 2, obsTex);
    bindTex(u.uVel, 0, vel.read.tex); bindTex(u.uSrc, 1, vel.read.tex);
    gl.uniform1f(u.dissipation, o.velDiss); blit(vel.write); vel.swap();
    bindTex(u.uVel, 0, vel.read.tex); bindTex(u.uSrc, 1, dye.read.tex);
    gl.uniform1f(u.dissipation, o.dyeDiss); blit(dye.write); dye.swap();
  }

  let time = 0;
  function render() {
    const u = use('display');
    bindTex(u.uDye, 0, dye.read.tex); bindTex(u.uText, 1, textTex);
    gl.uniform2f(u.res, W, H); gl.uniform1f(u.time, time % 100);
    gl.uniform1f(u.grid, 24 * o.dpr); gl.uniform1f(u.inkGlow, o.inkGlow);
    blit(null);
  }

  // pointer → splats, colour by position: cool supply on the left, warm return on the right
  const pointers = new Map();
  function colorAt(x, k) {
    const w = Math.min(1, Math.max(0, (x - 0.18) / 0.64));
    return [(1 - w) * k, w * k, 0];
  }
  function move(id, cx, cy) {
    const r = canvas.getBoundingClientRect();
    const x = (cx - r.left) / r.width, y = 1 - (cy - r.top) / r.height;
    const p = pointers.get(id);
    if (p) { p.dx += x - p.x; p.dy += y - p.y; p.x = x; p.y = y; p.moved = true; }
    else pointers.set(id, { x, y, dx: 0, dy: 0, moved: false });
  }
  function end(id) { pointers.delete(id); }

  let running = false, raf = 0, last = 0, onFrame = null;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 1 / 30); last = now; time += dt;
    if (onFrame) onFrame(time, dt);
    if (o.ambient) o.ambient(time, dt, api);
    for (const p of pointers.values()) {
      if (!p.moved) continue;
      const ar = W / H;
      const sp = Math.hypot(p.dx * ar, p.dy);
      splat(p.x, p.y, p.dx * 5200 * (ar > 1 ? ar : 1), p.dy * 5200, colorAt(p.x, Math.min(0.6, 0.12 + sp * 7)), 1);
      p.dx = p.dy = 0; p.moved = false;
    }
    step(dt);
    render();
  }

  const api = {
    gl, splat, step, render, resize, drawText, move, end, colorAt,
    get aspect() { return W / H; },
    set onFrame(f) { onFrame = f; },
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); pointers.clear(); },
    get running() { return running; },
    // Simulate quietly, then paint a single frame (reduced motion)
    still(steps, script) {
      for (let i = 0; i < steps; i++) { const t = time; script && script(t, 1 / 60, api); o.ambient && o.ambient(t, 1 / 60, api); step(1 / 60); time += 1 / 60; }
      render();
    },
  };
  resize(true);
  return api;
}

// House UI effects. Plain WebGL, no dependencies. Load with <script src="effects.js" defer>.
// Each effect is a <canvas data-fx="..."> placed inside the section it belongs to; the section receives the pointer.
// - data-fx="halftone": the square halftone printed under the glass, as a field. Squares fade out from one corner;
//   near the cursor they grow, take the cobalt and turn toward the block's 45-degree top face.
// - data-fx="field": slow light for field and dark stages. Navy (or black) with cobalt, violet and a little cyan,
//   moving on domain-warped noise over ~minutes, with grain so no gradient bands show. The cursor does not drag a
//   spotlight: it bends the field slowly toward itself, eased over about a second.
// - data-fx="cells": dark stages as a wall of glass cells with slow light behind them. Cobalt light fills the
//   cells; violet and magenta appear only as a thin dispersion fringe on lit rims; one cell is lit cyan ("this one").
//   Near the cursor the cells take a little more light (wide gaussian).
// - data-fx="lens": the glass block as a lens over the footer wordmark. Under the glass the letters become the
//   halftone print (squares), the rim refracts with a thin colour fringe. Follows the cursor; parks when it leaves.
// Rules for every effect: the cursor is followed through a critically damped ease (never 1:1); frames are drawn only
// while something is still moving; nothing runs offscreen; DPR is capped at 2; without WebGL, or with
// prefers-reduced-motion, the section keeps its CSS fallback (.h-motif) or a single static frame.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

  function program(gl, frag) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {}; const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(pr, i).name; u[name] = gl.getUniformLocation(pr, name); }
    return u;
  }
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

  // Shared driver: sizing, visibility, pointer easing, draw-on-demand.
  function mount(canvas, frag, opts) {
    const host = canvas.closest(opts.host || 'section, footer') || canvas.parentElement;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) return null;
    let u; try { u = program(gl, frag); } catch (e) { console.warn('[effects]', e); return null; }
    const st = { w: 1, h: 1, dpr: 1, mx: -1e4, my: -1e4, tx: -1e4, ty: -1e4, p: 0, tp: 0, t: opts.t0 || 0, visible: true, raf: 0, last: 0, gl, u, canvas };
    const rest = () => { if (opts.rest) { const [x, y] = opts.rest(st); st.tx = x; st.ty = y; } };
    const size = () => {
      const r = canvas.getBoundingClientRect(); st.dpr = Math.min(devicePixelRatio || 1, 2) * (opts.scale || 1);
      st.w = Math.max(1, Math.round(r.width * st.dpr)); st.h = Math.max(1, Math.round(r.height * st.dpr));
      canvas.width = st.w; canvas.height = st.h; gl.viewport(0, 0, st.w, st.h);
      if (opts.setup) opts.setup(st);
      if (st.tp === 0) { rest(); st.mx = st.tx; st.my = st.ty; }
      kick();
    };
    const frame = (now) => {
      st.raf = 0; const dt = Math.min(0.05, (now - (st.last || now)) / 1000); st.last = now; st.t += dt;
      // critically damped approach: frame-rate independent, no overshoot
      const e = 1 - Math.exp(-dt * ((st.params && st.params.follow) || opts.follow || 5)), ep = 1 - Math.exp(-dt * ((st.params && st.params.fade) || opts.fade || 2.5));
      if (st.mx < -9e3) { st.mx = st.tx; st.my = st.ty; }
      st.mx += (st.tx - st.mx) * e; st.my += (st.ty - st.my) * e; st.p += (st.tp - st.p) * ep;
      opts.draw(st);
      const moving = Math.abs(st.tx - st.mx) + Math.abs(st.ty - st.my) > 0.3 || Math.abs(st.tp - st.p) > 0.002;
      if (st.visible && (moving || (opts.always && !reduce))) st.raf = requestAnimationFrame(frame); else st.last = 0;
    };
    const kick = () => { if (!st.raf && st.visible) st.raf = requestAnimationFrame(frame); };
    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(([en]) => { st.visible = en.isIntersecting; if (st.visible) kick(); }).observe(canvas);
    if (fine && !reduce) {
      host.addEventListener('pointermove', (ev) => {
        const r = canvas.getBoundingClientRect();
        st.tx = (ev.clientX - r.left) * st.dpr; st.ty = (ev.clientY - r.top) * st.dpr; st.tp = 1;
        if (opts.clamp) opts.clamp(st);
        kick();
      });
      host.addEventListener('pointerleave', () => { st.tp = 0; rest(); kick(); });
    }
    document.addEventListener('visibilitychange', () => { st.visible = !document.hidden; kick(); });
    host.classList.add('fx-on');
    st.resize = size; st.kick = kick; st.opts = opts; size();
    return st;
  }

  // ---- halftone field (hero) ----
  // Tunable: data-fx-params='{"cyanShare":0.12,...}' overrides these defaults (kit/tuner.html writes the JSON).
  // tuned by Luis in kit/tuner.html, 2026-11-12
  const HALFTONE_DEFAULTS = {
    cell: 14, sigma: 185, baseAlpha: .16, minSize: .22, maxSize: .46, maxAlpha: .26, rot: 45, swirl: 30,
    cyanShare: .03, cyanMaxSize: .55, cyanAlpha: .4, cyanRot: -45, cyanSwirl: -70,
    follow: 4.4, fade: 1.6, ink: '#00225A', hot: '#2346FF', cyan: '#59EDED',
  };
  const HALFTONE = `precision mediump float;
uniform vec2 u_res; uniform vec2 u_m; uniform float u_p, u_cell, u_r;
uniform float u_base, u_min, u_max, u_maxA, u_rot, u_swirl, u_cyShare, u_cyMax, u_cyA, u_cyRot, u_cySwirl;
uniform vec3 u_ink, u_hot, u_cy;
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 id = floor(px / u_cell), c = (id + .5) * u_cell;
  vec2 uv = c / u_res;
  // the resting field: strongest at the top left, gone by the middle of the stage
  float base = u_base * (1. - smoothstep(0., 1., length((uv - vec2(.08, -.05)) / vec2(.78, 1.05))));
  // the cursor's reach: a wide, flat gaussian (sigma = u_r), eased in and out by u_p
  vec2 dm = c - u_m;
  float k = exp(-dot(dm, dm) / (2. * u_r * u_r)) * u_p;
  // a few cells are cyan: their own size, strength and turn
  float cy = step(hh(id + 3.7), u_cyShare);
  float size = mix(u_min, mix(u_max, u_cyMax, cy), k) * u_cell;
  // turn: rot at the centre of the reach; swirl adds most on the ring halfway out, so the field twists like a vortex
  float a = k * mix(u_rot, u_cyRot, cy) + 4. * k * (1. - k) * mix(u_swirl, u_cySwirl, cy);
  vec2 l = mat2(cos(a), -sin(a), sin(a), cos(a)) * (px - c);
  float sd = max(abs(l.x), abs(l.y)) - size * .5;
  float cov = 1. - smoothstep(-.7, .7, sd);
  float alpha = (base + k * mix(u_maxA, u_cyA, cy)) * cov;
  vec3 col = mix(u_ink, mix(u_hot, u_cy, cy), smoothstep(0., .7, k));
  gl_FragColor = vec4(col * alpha, alpha);
}`;
  for (const cv of document.querySelectorAll('canvas[data-fx="halftone"]')) {
    let given = {}; try { given = JSON.parse(cv.dataset.fxParams || '{}'); } catch (e) { console.warn('[effects] bad data-fx-params', e); }
    const P = Object.assign({}, HALFTONE_DEFAULTS, cv.dataset.fxCell ? { cell: +cv.dataset.fxCell } : {}, given);
    const rad = Math.PI / 180;
    const st = mount(cv, HALFTONE, {
      host: '.h-hero, section', follow: P.follow, fade: P.fade,
      draw: (s) => {
        const { gl, u } = s, q = s.params;
        gl.uniform2f(u.u_res, s.w, s.h); gl.uniform2f(u.u_m, s.mx, s.my); gl.uniform1f(u.u_p, s.p);
        gl.uniform1f(u.u_cell, q.cell * s.dpr); gl.uniform1f(u.u_r, q.sigma * s.dpr);
        gl.uniform1f(u.u_base, q.baseAlpha); gl.uniform1f(u.u_min, q.minSize); gl.uniform1f(u.u_max, q.maxSize); gl.uniform1f(u.u_maxA, q.maxAlpha);
        gl.uniform1f(u.u_rot, q.rot * rad); gl.uniform1f(u.u_swirl, q.swirl * rad);
        gl.uniform1f(u.u_cyShare, q.cyanShare); gl.uniform1f(u.u_cyMax, q.cyanMaxSize); gl.uniform1f(u.u_cyA, q.cyanAlpha);
        gl.uniform1f(u.u_cyRot, q.cyanRot * rad); gl.uniform1f(u.u_cySwirl, q.cyanSwirl * rad);
        gl.uniform3fv(u.u_ink, hex(q.ink)); gl.uniform3fv(u.u_hot, hex(q.hot)); gl.uniform3fv(u.u_cy, hex(q.cyan));
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    });
    if (!st) { cv.remove(); continue; }
    st.params = P; cv.__fx = st;   // a tuner can change st.params / st.opts and call st.kick()
  }
  // ---- field (field and dark stages) ----
  const FIELD = `precision mediump float;
uniform vec2 u_res, u_m; uniform float u_p, u_t, u_amt;
uniform vec3 u_base, u_a, u_b, u_c, u_d;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 w = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1., 0.)), w.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), w.x), w.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + 17.; a *= .5; } return s; }
void main() {
  vec2 uv = gl_FragCoord.xy / u_res; uv.y = 1. - uv.y;
  vec2 q = vec2(uv.x * u_res.x / u_res.y, uv.y);
  vec2 m = u_m / u_res.y;
  vec2 d = q - m; float md = exp(-dot(d, d) * 2.2) * u_p;      // the cursor's reach, soft and wide
  float t = u_t * .03;
  vec2 w = vec2(fbm(q * 1.1 + vec2(t, -t)), fbm(q * 1.1 + vec2(-t * .8, t * 1.1) + 5.2));
  w -= d * md * .45;                                            // the field leans toward the cursor
  float f1 = fbm(q * .85 + w * 1.7 + t);
  float f2 = fbm(q * 1.05 - w * 1.4 - t * .7 + 3.1);
  float zone = smoothstep(.1, 1.05, uv.x) * (1. - .45 * uv.y);  // light lives right and high, away from text
  zone = mix(zone, 1., md * .55);
  vec3 col = u_base;
  col = mix(col, u_a, smoothstep(.38, .82, f1) * u_amt * zone);
  col = mix(col, u_b, smoothstep(.48, .88, f2) * u_amt * .85 * zone);
  col = mix(col, u_c, smoothstep(.55, .95, f1 * f2 * 1.9) * u_amt * .4 * zone);
  col = mix(col, u_d, smoothstep(.62, .98, f2 * 1.3 - f1 * .3) * u_amt * .5 * zone);
  col += (h(gl_FragCoord.xy + fract(u_t * 7.) * 91.) - .5) * (3. / 255.);   // grain: no bands
  gl_FragColor = vec4(col, 1.);
}`;
  for (const cv of document.querySelectorAll('canvas[data-fx="field"]')) {
    const dark = !!cv.closest('.h-dark');
    // data-fx-colors="base,a,b,c,d" overrides the palette (used by the colour study)
    const cs = (cv.dataset.fxColors || `${dark ? '#000000' : '#00225A'},#2346FF,#6A3DFF,#F0529C,#6A3DFF`).split(',').map(hex);
    const [base, a, b, c, d] = [cs[0], cs[1], cs[2], cs[3], cs[4] || cs[3]];
    const amt = parseFloat(cv.dataset.fxAmount) || (dark ? .62 : .6);   // data-fx-amount: strength 0..1
    mount(cv, FIELD, {
      scale: .5, always: true, follow: 1.4, fade: 1.2, t0: Math.random() * 400,
      draw: (s) => {
        const { gl, u } = s;
        gl.uniform2f(u.u_res, s.w, s.h); gl.uniform2f(u.u_m, s.mx, s.my); gl.uniform1f(u.u_p, s.p);
        gl.uniform1f(u.u_t, s.t); gl.uniform1f(u.u_amt, amt);
        gl.uniform3fv(u.u_base, base); gl.uniform3fv(u.u_a, a); gl.uniform3fv(u.u_b, b); gl.uniform3fv(u.u_c, c); gl.uniform3fv(u.u_d, d);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    }) || cv.remove();
  }

  // ---- cells (field and dark stages, cohesion version) ----
  const CELLS = `precision mediump float;
uniform vec2 u_res, u_m, u_lit; uniform float u_p, u_t, u_cell, u_amt;
uniform vec3 u_base, u_glass, u_a, u_b, u_c, u_cy;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 w = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1., 0.)), w.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), w.x), w.y); }
float box(vec2 p, float b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 id = floor(px / u_cell), c = (id + .5) * u_cell, l = px - c;
  vec2 uv = c / u_res;
  // light behind the wall: slow, low-frequency, kept to the right and top, away from the text
  float t = u_t * .025;
  float L = n(c / 520. + vec2(t, -t * .7)) * .6 + n(c / 260. - vec2(t * .8, t * .3) + 7.) * .4;
  L = smoothstep(.35, .95, L) * smoothstep(.05, 1., uv.x) * (1. - .5 * uv.y);
  vec2 dm = c - u_m; float k = exp(-dot(dm, dm) / (2. * pow(u_cell * 4.5, 2.))) * u_p;
  L = clamp(L * u_amt + k * .28, 0., 1.);
  float sd = box(l, u_cell * .5 - u_cell * .06, u_cell * .14);
  float inside = 1. - smoothstep(-.8, .8, sd);
  vec3 cell = mix(u_glass, u_a, L);
  // rim: a thin highlight from the upper left, and dispersion (violet one side, magenta the other) only where lit
  float rim = (1. - smoothstep(0., 2.2, abs(sd + 1.2))) * inside;
  float side = dot(normalize(l + 1e-4), normalize(vec2(-.7, -.7)));
  vec3 fringe = mix(u_c, u_b, side * .5 + .5);
  cell += rim * (vec3(.75, .85, 1.) * max(side, 0.) * .4 * L + fringe * L * L * .7);   // rims only where light falls
  // the lit cell: one fixed cell, plus the cell under the cursor
  float lit = step(length(id - floor(u_lit / u_cell)), .5) * (.75 + .25 * sin(u_t * .8));
  float cy = lit * (1. - smoothstep(-u_cell * .3, 0., sd));
  cell = mix(cell, u_cy, cy * .92);
  vec3 col = mix(u_base, cell, inside);
  col += (h(gl_FragCoord.xy + fract(u_t * 7.) * 91.) - .5) * (3. / 255.);
  gl_FragColor = vec4(col, 1.);
}`;
  for (const cv of document.querySelectorAll('canvas[data-fx="cells"]')) {
    const dark = !!cv.closest('.h-dark');
    const base = hex(dark ? '#000000' : '#00225A'), glass = hex(dark ? '#03060D' : '#022560');
    const a = hex('#2346FF'), b = hex('#6A3DFF'), c = hex('#F0529C'), cy = hex('#59EDED');
    const at = (cv.dataset.fxLit || '0.78,0.3').split(',').map(Number);
    mount(cv, CELLS, {
      always: true, follow: 3, fade: 1.6, t0: Math.random() * 400,
      draw: (s) => {
        const { gl, u } = s, cell = (parseFloat(cv.dataset.fxCell) || 60) * s.dpr;
        gl.uniform2f(u.u_res, s.w, s.h); gl.uniform2f(u.u_m, s.mx, s.my); gl.uniform1f(u.u_p, s.p);
        gl.uniform2f(u.u_lit, at[0] * s.w, at[1] * s.h);
        gl.uniform1f(u.u_t, s.t); gl.uniform1f(u.u_cell, cell); gl.uniform1f(u.u_amt, dark ? .42 : .45);
        gl.uniform3fv(u.u_base, base); gl.uniform3fv(u.u_glass, glass); gl.uniform3fv(u.u_a, a);
        gl.uniform3fv(u.u_b, b); gl.uniform3fv(u.u_c, c); gl.uniform3fv(u.u_cy, cy);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    }) || cv.remove();
  }

  // ---- lens (footer wordmark) ----
  const LENS = `precision mediump float;
uniform sampler2D u_tex; uniform vec2 u_res, u_m; uniform float u_half, u_rad, u_cell, u_bev;
uniform vec3 u_fg, u_a, u_b, u_glass;
float box(vec2 p) { vec2 q = abs(p) - vec2(u_half) + u_rad; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - u_rad; }
float ink(vec2 px) { return texture2D(u_tex, clamp(px / u_res, 0., 1.)).a; }
void main() {
  vec2 px = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 d = px - u_m;
  float sd = box(d);
  float plain = ink(px);
  if (sd > 1.5) { gl_FragColor = vec4(u_fg * plain, plain); return; }
  vec2 nrm = normalize(vec2(box(d + vec2(1., 0.)) - box(d - vec2(1., 0.)), box(d + vec2(0., 1.)) - box(d - vec2(0., 1.))) + 1e-5);
  float e = clamp(-sd / u_bev, 0., 1.);              // 0 at the rim, 1 past the bevel
  float bend = (1. - e) * (1. - e);
  vec2 look = u_m + d * .7 - nrm * bend * u_bev * 1.1; // magnified, refracted at the rim
  // under the glass: the magnified letters printed as squares
  vec2 cell = (floor(px / u_cell) + .5) * u_cell;
  float cov = ink(u_m + (cell - u_m) * .7 - nrm * bend * u_bev * 1.1);
  float s = sqrt(cov) * .86 * u_cell;
  float sq = 1. - smoothstep(-.7, .7, max(abs(px.x - cell.x), abs(px.y - cell.y)) - s * .5);
  vec3 print = mix(u_a, u_b, clamp(.5 + d.x / (u_half * 2.2) - d.y / (u_half * 3.), 0., 1.));
  // the bevel shows the letters themselves, split into a thin fringe
  float off = bend * u_bev * .22;
  vec3 rim = vec3(ink(look + nrm * off), ink(look), ink(look - nrm * off));
  vec3 col = u_glass * .55 + print * sq * e + rim * u_fg * (1. - e);
  float spec = pow(max(dot(nrm, normalize(vec2(-.6, -.8))), 0.), 6.) * bend;
  float edge = 1. - smoothstep(0., 1.6, abs(sd + .8));
  col += vec3(.9, 1., 1.) * (spec * .55 + edge * .35);
  float inside = 1. - smoothstep(-1., 1., sd);
  vec4 outer = vec4(u_fg * plain, plain);
  gl_FragColor = mix(outer, vec4(col, 1.), inside);
}`;
  for (const cv of document.querySelectorAll('canvas[data-fx="lens"]')) {
    const word = cv.parentElement.querySelector('[data-lens-text]');
    if (!word) { cv.remove(); continue; }
    const fg = hex('#F2F6FC'), a = hex('#2346FF'), b = hex('#59EDED'), glass = hex('#0B1A3A');
    let tex = null;
    const lay = { half: 0 };
    const st = mount(cv, LENS, {
      host: 'footer, section', follow: 6, fade: 3,
      rest: (s) => [s.w * .64, s.h * .52],
      clamp: (s) => { const m = lay.half * .55; s.tx = Math.min(s.w - m, Math.max(m, s.tx)); s.ty = Math.min(s.h - m, Math.max(m, s.ty)); },
      setup: (s) => {
        // bake the wordmark into a texture, laid out where the DOM text sits
        const { gl } = s, cr = cv.getBoundingClientRect(), wr = word.getBoundingClientRect(), cs = getComputedStyle(word);
        const c2 = document.createElement('canvas'); c2.width = s.w; c2.height = s.h;
        const x = c2.getContext('2d'), fs = parseFloat(cs.fontSize) * s.dpr;
        x.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
        const mt = x.measureText(word.textContent), lh = parseFloat(cs.lineHeight) * s.dpr;
        const asc = mt.fontBoundingBoxAscent, desc = mt.fontBoundingBoxDescent;
        const base = (wr.top - cr.top) * s.dpr + (lh - (asc + desc)) / 2 + asc;
        // place each letter where the DOM put it (exact kerning and tracking match)
        const node = word.firstChild, rg = document.createRange(); x.fillStyle = '#fff';
        for (let i = 0; i < node.length; i++) {
          rg.setStart(node, i); rg.setEnd(node, i + 1);
          x.fillText(node.data[i], (rg.getBoundingClientRect().left - cr.left) * s.dpr, base);
        }
        if (!tex) tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2);
        lay.half = Math.min(s.h * .42, 230 * s.dpr);
      },
      draw: (s) => {
        const { gl, u } = s;
        gl.uniform2f(u.u_res, s.w, s.h); gl.uniform2f(u.u_m, s.mx, s.my);
        gl.uniform1f(u.u_half, lay.half); gl.uniform1f(u.u_rad, lay.half * .16); gl.uniform1f(u.u_bev, lay.half * .2);
        gl.uniform1f(u.u_cell, (parseFloat(cv.dataset.fxCell) || 9) * s.dpr);
        gl.uniform3fv(u.u_fg, fg); gl.uniform3fv(u.u_a, a); gl.uniform3fv(u.u_b, b); gl.uniform3fv(u.u_glass, glass);
        gl.uniform1i(u.u_tex, 0);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    });
    if (!st) { cv.remove(); continue; }
    cv.parentElement.classList.add('fx-lens-on');
    // re-bake once web fonts and the wordmark fit (kit.js) have settled
    document.fonts?.ready.then(() => requestAnimationFrame(st.resize));
  }
})();

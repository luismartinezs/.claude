// House UI cell row: a row (or wall) of small squares, one per site or page; one is lit cyan, the rest are blue.
// Near the cursor the squares grow and turn (a lens passing over), eased, never 1:1. Optional sweep when it comes into view.
// Markup: <div data-cell-row data-cells-params='{"n":41,"cols":41,"lit":27}' role="img" aria-label="..."></div>
// A tuner can change el.__cells.params and call el.__cells.rebuild() or .kick().
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const DEFAULTS = {
    n: 41, cols: 41, lit: 27, cell: 8, gap: 4, size: 1, radius: .22,
    // resting colour: 'flat' = one colour for every square; 'tints' = each square a fixed mix of tintA..tintB.
    // Near the cursor squares move toward hoverColor; the lit square turns cyan (always, or only near the cursor).
    // tuned by Luis in kit/tuner.html, 2026-11-12: flat blue-500 at rest
    restMode: 'flat', rest: '#3E6DFE', tintA: '#3E6DFE', tintB: '#1138D5', tintSpread: 1,
    restAlpha: .85, hoverColor: '#2346FF', colourGain: 1.6, litColor: '#59EDED', litAtRest: true, litRing: false,
    reach: 4, scale: 1.3, twirl: 20, ringTwirl: 0, follow: 9, fade: 4,
    sweep: true, sweepStep: 28,
  };
  for (const el of document.querySelectorAll('[data-cell-row]')) {
    let given = {}; try { given = JSON.parse(el.dataset.cellsParams || '{}'); } catch (e) { console.warn('[cells] bad params', e); }
    const st = { params: Object.assign({}, DEFAULTS, given), cells: [], centers: [], k: [], mx: 0, my: 0, tx: 0, ty: 0, p: 0, tp: 0, raf: 0, last: 0 };
    el.__cells = st;
    const lit = (i) => [].concat(st.params.lit).includes(i);   // lit: one index or a list
    el.style.display = 'grid'; el.style.width = 'max-content'; el.style.maxWidth = '100%';
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const mixc = (x, y, t) => x.map((v, i) => Math.round(v + (y[i] - v) * t));
    const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
    // a fixed pseudo-random number per square, so the tints do not change between frames or rebuilds
    const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const style = () => {
      const q = st.params, cs = q.cell * q.size;
      el.style.gridTemplateColumns = `repeat(${q.cols}, ${cs}px)`; el.style.gap = q.gap * q.size + 'px';
      const A = rgb(q.tintA), B = rgb(q.tintB);
      st.restRGB = st.cells.map((c, i) => q.restMode === 'tints' ? mixc(A, B, .5 + (rnd(i) - .5) * q.tintSpread) : rgb(q.rest));
      st.hoverRGB = rgb(q.hoverColor); st.litRGB = rgb(q.litColor);
      st.cells.forEach((c, i) => {
        const isLit = lit(i);
        c.style.cssText = `width:${cs}px;height:${cs}px;border-radius:${cs * q.radius}px;display:block;will-change:transform;position:relative;` +
          (isLit && q.litRing ? 'box-shadow:0 0 0 1px #0B9D9D;' : '');
        c.dataset.alpha = isLit && q.litAtRest ? 1 : q.restAlpha;
      });
      paint();
    };
    // colour per square: rest colour, pulled toward the hover colour by the cursor's reach; the lit square toward cyan
    const paint = () => {
      const q = st.params;
      st.cells.forEach((c, i) => {
        const t = Math.min(1, (st.k[i] || 0) * q.colourGain), isLit = lit(i);
        let col;
        if (isLit) col = q.litAtRest ? st.litRGB : mixc(st.restRGB[i], st.litRGB, t);
        else col = mixc(st.restRGB[i], st.hoverRGB, t);
        c.style.background = css(col);
        c.style.opacity = isLit && (q.litAtRest || t > .5) ? 1 : +c.dataset.alpha + (1 - c.dataset.alpha) * t;
      });
    };
    const measure = () => {
      const r = el.getBoundingClientRect();
      st.centers = st.cells.map((c) => { const b = c.getBoundingClientRect(); return [b.left - r.left + b.width / 2, b.top - r.top + b.height / 2]; });
    };
    st.rebuild = () => {
      el.textContent = ''; st.cells = [];
      for (let i = 0; i < st.params.n; i++) { const c = document.createElement('i'); st.cells.push(c); el.append(c); }
      style(); measure(); apply();
    };
    const apply = () => {
      const q = st.params, sg = q.reach * (q.cell + q.gap) * q.size, s2 = 2 * sg * sg;   // reach is counted in squares
      st.cells.forEach((c, i) => {
        const [x, y] = st.centers[i] || [0, 0], dx = x - st.mx, dy = y - st.my;
        const k = Math.exp(-(dx * dx + dy * dy) / s2) * st.p; st.k[i] = k;
        const turn = k * q.twirl + 4 * k * (1 - k) * q.ringTwirl;
        c.style.transform = k > .002 ? `scale(${1 + (q.scale - 1) * k}) rotate(${turn}deg)` : '';
        c.style.zIndex = k > .002 ? (lit(i) ? 3 : 2) : (lit(i) ? 1 : '');
      });
      paint();
    };
    const frame = (now) => {
      st.raf = 0; const dt = Math.min(.05, (now - (st.last || now)) / 1000); st.last = now; const q = st.params;
      const e = 1 - Math.exp(-dt * q.follow), ep = 1 - Math.exp(-dt * q.fade);
      st.mx += (st.tx - st.mx) * e; st.my += (st.ty - st.my) * e; st.p += (st.tp - st.p) * ep; apply();
      if (Math.abs(st.tx - st.mx) + Math.abs(st.ty - st.my) > .2 || Math.abs(st.tp - st.p) > .002) st.raf = requestAnimationFrame(frame); else st.last = 0;
    };
    st.kick = () => { style(); if (!st.raf) st.raf = requestAnimationFrame(frame); };
    // the pointer is read over the row and a margin around it (its parent), so the lens arrives before the cursor does
    const host = el.parentElement || el;
    if (fine && !reduce) {
      host.addEventListener('pointermove', (ev) => {
        const r = el.getBoundingClientRect(); st.tx = ev.clientX - r.left; st.ty = ev.clientY - r.top;
        if (st.p < .01) { st.mx = st.tx; st.my = st.ty; }
        st.tp = 1; st.kick();
      });
      host.addEventListener('pointerleave', () => { st.tp = 0; st.kick(); });
    }
    new ResizeObserver(measure).observe(el);
    st.rebuild();
    // sweep once on view: the squares appear left to right, as if a lens passed over the row
    st.sweep = () => {
      if (reduce || !st.params.sweep) return;
      st.cells.forEach((c, i) => c.animate(
        [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.35)', offset: .45 }, { opacity: +c.dataset.alpha, transform: 'none' }],
        { duration: 900, delay: (i % st.params.cols) * st.params.sweepStep + Math.floor(i / st.params.cols) * 40, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { st.sweep(); io.disconnect(); } }, { threshold: .5 });
      io.observe(el);
    }
  }
})();

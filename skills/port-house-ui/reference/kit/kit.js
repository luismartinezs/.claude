// House UI behaviour, draft 2. No dependencies. Load with <script src="kit.js" defer>.
// - Header gains a hairline once the page scrolls.
// - [data-reveal] elements fade up once when they enter the viewport.
// - [data-demo]: children with [data-at="ms"] get .on at that time after the demo enters the viewport;
//   [data-replay] restarts it; [data-mark="n"] buttons show the matching [data-card="n"].
// - .h-btn text is wrapped in .h-btn__label > span for the hover label roll.
// - [data-fit] text is sized so its line fills its parent's content width; data-fit="0.9" fills 90% (the footer wordmark).
// - Cell pattern helpers: .h-tab gets its three cells; [data-progress="14/24"] draws a cell bar;
//   .h-stat__cells[data-cells-of="20"][data-cells-x="13"] draws a stat's cell row.
// - [data-litcard]: the lit card's edge layers and its eased cursor follow (tilt, rim light, sheen).
// - [data-menu]: burger + full-screen mobile menu. [data-sheet="id"]: bottom sheet over a scrim (window.hOpenSheet).
// prefers-reduced-motion: everything is shown in its final state at once.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const header = document.querySelector('.h-header');
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  for (const b of document.querySelectorAll('.h-btn')) {
    if (b.querySelector('.h-btn__label')) continue;
    const t = [...b.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!t) continue;
    const outer = document.createElement('span'); outer.className = 'h-btn__label';
    const inner = document.createElement('span'); inner.textContent = t.textContent.trim();
    outer.append(inner); t.replaceWith(outer);
  }


  const cells = (n, cls) => Array.from({ length: n }, (_, i) => `<i${cls(i) ? ` class="${cls(i)}"` : ''}></i>`).join('');
  document.querySelectorAll('.h-tab').forEach((t) => { if (!t.querySelector('.h-tab__cells')) t.insertAdjacentHTML('beforeend', `<span class="h-tab__cells" aria-hidden="true">${cells(3, () => '')}</span>`); });
  document.querySelectorAll('[data-progress]').forEach((el) => {
    const [done, total] = el.dataset.progress.split('/').map(Number);
    el.innerHTML = cells(total, (i) => (i < done ? 'is-on' : i === done ? 'is-lit' : ''));
    el.setAttribute('role', 'progressbar'); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', total); el.setAttribute('aria-valuenow', done);
  });
  document.querySelectorAll('[data-cells-of]').forEach((el) => {
    const x = (el.dataset.cellsX || '').split(',').map(Number);
    el.innerHTML = cells(+el.dataset.cellsOf, (i) => (x.includes(i) ? 'is-x' : '')); el.setAttribute('aria-hidden', 'true');
  });

  // mobile menu: [data-menu] toggles the full-screen menu named by aria-controls
  for (const btn of document.querySelectorAll('[data-menu]')) {
    const menu = document.getElementById(btn.getAttribute('aria-controls')); if (!menu) continue;
    menu.querySelectorAll('nav a').forEach((a, i) => a.style.setProperty('--i', i));
    const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
    const set = (open) => {
      btn.setAttribute('aria-expanded', String(open)); btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.documentElement.classList.toggle('h-menu-open', open);
      if (open) { menu.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open'))); menu.querySelector('a, button')?.focus({ preventScroll: true }); }
      else { menu.classList.remove('is-open'); setTimeout(() => { if (!isOpen()) menu.hidden = true; }, reduce ? 0 : 350); }
    };
    btn.addEventListener('click', () => set(!isOpen()));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus(); } });
    matchMedia('(min-width: 761px)').addEventListener('change', (m) => { if (m.matches && isOpen()) set(false); });
  }

  // bottom sheets: [data-sheet="id"] opens .h-sheet#id over a scrim; scrim, Escape or [data-sheet-close] closes it
  const openSheet = (sheet, opener) => {
    let scrim = document.querySelector('.h-scrim');
    if (!scrim) { scrim = document.createElement('div'); scrim.className = 'h-scrim'; scrim.hidden = true; document.body.append(scrim); }
    const close = () => {
      sheet.classList.remove('is-open'); scrim.classList.remove('is-open'); document.documentElement.style.overflow = '';
      setTimeout(() => { if (!sheet.classList.contains('is-open')) { sheet.hidden = true; scrim.hidden = true; } }, reduce ? 0 : 450);
      removeEventListener('keydown', esc); (opener || document.body).focus?.();
    };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    sheet.hidden = false; scrim.hidden = false; document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => { sheet.classList.add('is-open'); scrim.classList.add('is-open'); }));
    scrim.onclick = close; sheet.querySelectorAll('[data-sheet-close]').forEach((b) => (b.onclick = close));
    addEventListener('keydown', esc);
    (sheet.querySelector('[data-sheet-close]') || sheet).focus?.();
  };
  window.hOpenSheet = openSheet;
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-sheet]'); if (!o) return;
    const sheet = document.getElementById(o.dataset.sheet); if (sheet) { e.preventDefault(); openSheet(sheet, o); }
  });

  const fits = document.querySelectorAll('[data-fit]');
  const fit = () => fits.forEach((el) => {
    const box = el.parentElement, cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.style.fontSize = ''; const f = parseFloat(getComputedStyle(el).fontSize);
    // negative tracking is also applied after the last letter, so the ink runs past the box by that much
    const ls = parseFloat(getComputedStyle(el).letterSpacing) || 0;
    const share = parseFloat(el.dataset.fit) || 1;
    el.style.fontSize = (f * avail * share / (el.getBoundingClientRect().width - ls)).toFixed(2) + 'px';
  });
  if (fits.length) { fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit); }

  const reveals = document.querySelectorAll('[data-reveal]');
  if (reduce || !('IntersectionObserver' in window)) reveals.forEach((el) => el.classList.add('is-in'));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -10% 0px' });
    reveals.forEach((el) => io.observe(el));
  }

  for (const demo of document.querySelectorAll('[data-demo]')) {
    const steps = [...demo.querySelectorAll('[data-at]')];
    let timers = [];
    const run = () => {
      timers.forEach(clearTimeout); steps.forEach((s) => s.classList.remove('on'));
      if (reduce) { steps.forEach((s) => s.classList.add('on')); return; }
      void demo.offsetWidth;
      timers = steps.map((s) => setTimeout(() => s.classList.add('on'), +s.dataset.at));
    };
    const root = demo.closest('section') || demo;
    root.querySelector('[data-replay]')?.addEventListener('click', run);
    if (reduce) run();
    else {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { run(); io.disconnect(); } }, { threshold: 0.35 });
      io.observe(demo);
    }
    demo.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mark]'); if (!m) return;
      demo.querySelectorAll('[data-mark]').forEach((b) => b.setAttribute('aria-pressed', String(b === m)));
      demo.querySelectorAll('[data-card]').forEach((c) => { c.hidden = c.dataset.card !== m.dataset.mark; });
    });
  }

  for (const list of document.querySelectorAll('[role="tablist"]')) {
    list.addEventListener('click', (e) => {
      const t = e.target.closest('[role="tab"]'); if (!t) return;
      list.querySelectorAll('[role="tab"]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    });
  }

  // Lit card: the cursor is followed through a critically damped spring (frequency 7), never 1:1; it draws only while
  // something moves. Tilt is 2° at most (4° across the card). Touch screens and reduced motion keep the resting arc.
  for (const card of document.querySelectorAll('[data-litcard]')) {
    for (const k of ['arc', 'rim']) if (!card.querySelector(':scope > .h-litcard__' + k)) {
      const i = document.createElement('i'); i.className = 'h-litcard__' + k; i.setAttribute('aria-hidden', 'true'); card.prepend(i);
    }
    if (reduce || !matchMedia('(hover: hover)').matches) continue;
    const W = 7, AMP = 4, s = { x: .8, y: 0, l: 0 }, v = { x: 0, y: 0, l: 0 }, t = { x: .8, y: 0, l: 0 };
    let raf = 0, last = 0;
    const frame = (now) => {
      const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      let moving = false;
      for (const k of ['x', 'y', 'l']) {
        v[k] += (W * W * (t[k] - s[k]) - 2 * W * v[k]) * dt; s[k] += v[k] * dt;
        if (Math.abs(t[k] - s[k]) > .001 || Math.abs(v[k]) > .001) moving = true;
      }
      const st = card.style;
      st.setProperty('--lc-x', (s.x * 100).toFixed(2) + '%'); st.setProperty('--lc-y', (s.y * 100).toFixed(2) + '%');
      st.setProperty('--lc-lift', s.l.toFixed(3));
      st.setProperty('--lc-ry', ((s.x - .5) * AMP * s.l).toFixed(3) + 'deg'); st.setProperty('--lc-rx', ((.5 - s.y) * AMP * s.l).toFixed(3) + 'deg');
      raf = moving ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    card.addEventListener('pointermove', (e) => { const r = card.getBoundingClientRect(); t.x = (e.clientX - r.left) / r.width; t.y = (e.clientY - r.top) / r.height; t.l = 1; kick(); });
    card.addEventListener('pointerleave', () => { t.l = 0; kick(); });
  }
})();

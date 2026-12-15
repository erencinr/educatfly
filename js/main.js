/* =========================================================
   EducatFLY — Ana sayfa: tek ekranlık gökyüzü
   Tüm ürünler aynı anda havada süzülür; bulutlar akıp geçer.
   Ürüne tıklayınca ürün kameraya doğru uçar ve atölye sayfası açılır.
   ========================================================= */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const body = document.body;
  const reduced = window.SKY_REDUCED;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeIn = t => t * t * t;

  initMenu();
  const sky = createSky($('#skyBack'), $('#skyFront'), { horizon: .6 });

  // Yerleşim: x,y ekran oranı; w = genişlik (taban ölçüye oranla); d = derinlik (büyük = uzak)
  const LAYOUT = {
    desk: {
      f3p:     { x: .585, y: .46, w: .355, d: 1.0, rot: 0 },
      ucak:    { x: .16, y: .31, w: .23, d: 1.6, rot: -4 },
      diy:     { x: .86, y: .21, w: .21, d: 1.7, rot: -4 },
      roket:   { x: .34, y: .25, w: .15, d: 1.9, rot: 0 }
    },
    mob: {
      f3p:     { x: .40, y: .445, w: .59, d: 1.0, rot: 0 },
      ucak:    { x: .25, y: .17, w: .40, d: 1.5, rot: -4 },
      diy:     { x: .75, y: .17, w: .40, d: 1.6, rot: -4 },
      roket:   { x: .82, y: .46, w: .24, d: 1.4, rot: 0 }
    }
  };

  // F3P görseli ve hareketli SVG modelleri aynı sahnede.
  const flies = [...document.querySelectorAll('.fly')].map((el, i) => {
    const inner = el.querySelector('.fly__img');
    const model = MODELS.mount(inner, inner.dataset.model);
    return { el, i, key: el.dataset.key, ar: model.ar, model, inner, pos: null, hover: 0 };
  });

  let W = 0, H = 0, mobile = false;
  function layout() {
    W = innerWidth; H = innerHeight; mobile = W < 760 || W / H < .9;
    const L = mobile ? LAYOUT.mob : LAYOUT.desk;
    const base = mobile ? Math.min(W, H * .62) : Math.min(W, H * 1.65);
    for (const f of flies) {
      const p = L[f.key];
      const limit = f.key === 'f3p' && mobile ? H * clamp(.27 * H / 760, .21, .27) : Infinity;
      const scale = f.key === "f3p" ? .88 : 1;
      const w = Math.round(Math.min(base * p.w, limit) * scale);
      f.pos = { ...p, wpx: w, hpx: Math.round(w * f.ar) };
      f.el.style.width = w + 'px';
      f.el.style.zIndex = String(Math.round(100 - p.d * 20));
    }
  }
  layout();
  addEventListener('resize', layout);

  // Fare
  let mx = 0, my = 0, tmx = 0, tmy = 0;
  if (matchMedia('(pointer: fine)').matches) {
    addEventListener('mousemove', e => { tmx = (e.clientX / W - .5) * 2; tmy = (e.clientY / H - .5) * 2; });
  }
  for (const f of flies) {
    f.el.addEventListener('mouseenter', () => { f.hot = true; });
    f.el.addEventListener('mouseleave', () => { f.hot = false; });
    f.el.addEventListener('focus', () => { f.hot = true; });
    f.el.addEventListener('blur', () => { f.hot = false; });
    f.el.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      leave(f);
    });
  }

  // Ayrılış geçişi
  let leaving = null;
  function leave(f) {
    if (leaving) return;
    leaving = { f, t0: performance.now() };
    body.classList.add('is-leaving');
    f.el.classList.add('is-chosen');
    setTimeout(() => { location.href = f.el.getAttribute('href'); }, reduced ? 50 : 900);
  }
  addEventListener('pageshow', e => {
    if (e.persisted) { leaving = null; body.classList.remove('is-leaving'); flies.forEach(f => f.el.classList.remove('is-chosen')); }
  });

  // Açılış
  const introStart = performance.now();
  const t0 = performance.now();

  function frame(now) {
    const t = (now - t0) / 1000;
    mx += (tmx - mx) * .05; my += (tmy - my) * .05;
    const ip = reduced ? 1 : clamp((now - introStart) / 1500);

    // ayrılırken kamera hızlanır
    let boost = 0;
    if (leaving) boost = easeIn(clamp((now - leaving.t0) / 900)) * 1.2;

    sky.draw(t, mx * .25, my * .05 + (1 - easeOut(ip)) * .35, 1.45, boost);

    for (const f of flies) {
      const p = f.pos;
      // giriş: her ürün sırayla uzaktan gelir
      const e = easeOut(clamp((ip - f.i * .1) / .7));
      const k = reduced ? 0 : 1;
      const bobY = (mobile ? .55 : 1) * Math.sin(t * (.9 + f.i * .13) + f.i * 1.9) * 10 * k / p.d;
      const bobX = Math.cos(t * (.6 + f.i * .1) + f.i) * 6 * k / p.d;
      const roll = Math.sin(t * .7 + f.i * 2.3) * 1.8 * k;
      f.hover += ((f.hot ? 1 : 0) - f.hover) * .12;

      let x = p.x * W + bobX - mx * 26 / p.d;
      let y = p.y * H + bobY - my * 14 / p.d;
      let s = lerp(.18, 1, e) * (1 + f.hover * .05);
      let op = clamp(e * 1.6);
      y += (1 - e) * H * .18;
      x += (1 - e) * (p.x - .5) * -W * .3;

      if (leaving) {
        const q = easeIn(clamp((now - leaving.t0) / 900));
        if (leaving.f === f) {
          x = lerp(x, W / 2, q); y = lerp(y, H / 2, q); s *= lerp(1, 3.2, q); op = 1 - clamp((q - .55) / .45);
        } else {
          s *= lerp(1, 1.6, q); op *= 1 - q;
          x += (x - W / 2) * q * .8; y += (y - H / 2) * q * .8;
        }
      }

      f.el.style.opacity = op.toFixed(3);
      f.el.style.transform = `translate3d(${(x - p.wpx / 2).toFixed(1)}px, ${(y - p.hpx / 2).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
      f.model.tick(t);
      f.inner.style.transform = `rotate(${(p.rot + roll + mx * 2.5 - f.hover * 2).toFixed(2)}deg)`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  body.classList.add('is-ready');
})();

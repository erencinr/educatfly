/* =========================================================
   EducatFLY — ortak gökyüzü motoru + menü
   createSky(backCanvas, frontCanvas, opts)
   - Bulutlar sonsuz döngüde kameraya doğru akar (uçuş hissi).
   - splitD'den yakın bulutlar ön canvas'a çizilir (ürünlerin önünden geçer).
   ========================================================= */
(() => {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCloud(seed) {
    const W = 640, H = 320, r = rng(seed);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const puffs = [];
    const n = 20 + Math.floor(r() * 16);
    for (let i = 0; i < n; i++) {
      const gx = (r() + r() + r() - 1.5) / 1.5;
      const spread = 1 - Math.abs(gx);
      const rad = H * (0.09 + 0.21 * spread * (0.45 + r() * 0.55));
      let y = H * 0.68 - spread * H * 0.24 * r() - rad * 0.15;
      if (y + rad > H * 0.9) y = H * 0.9 - rad;
      puffs.push({ x: W / 2 + gx * W * 0.33, y, rad });
    }
    puffs.sort((a, b) => b.y - a.y);
    for (const p of puffs) {
      const gr = g.createRadialGradient(p.x, p.y + p.rad * .3, 0, p.x, p.y + p.rad * .3, p.rad * 1.08);
      gr.addColorStop(0, 'rgba(170,190,222,.55)');
      gr.addColorStop(1, 'rgba(170,190,222,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y + p.rad * .3, p.rad * 1.08, 0, Math.PI * 2); g.fill();
    }
    for (const p of puffs) {
      const cx = p.x - p.rad * .16, cy = p.y - p.rad * .26;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, p.rad);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(.55, 'rgba(252,253,255,.88)');
      gr.addColorStop(1, 'rgba(245,248,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, p.rad, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  let TEXTURES = null;

  window.createSky = function (back, front, opts = {}) {
    TEXTURES = TEXTURES || Array.from({ length: 10 }, (_, i) => makeCloud(1337 + i * 97));
    // Bulut denizi: kamera bulutların üstünde, bulutlar sola doğru akar (yakındakiler daha hızlı)
    const speed = reduced ? 0 : (opts.speed ?? .1);   // dünya birimi / saniye
    const frontAlpha = opts.frontAlpha ?? .9;
    const horizon = opts.horizon ?? .6;
    const DMIN = .85, DMAX = 15;
    const bctx = back.getContext('2d');
    const fctx = front ? front.getContext('2d') : null;

    const r = rng(opts.seed ?? 2024);
    const clouds = [];
    const COUNT = opts.count ?? 190;
    for (let i = 0; i < COUNT; i++) {
      const k = r();
      let d, y, s, a = 1;
      if (k < .86) {              // ufka kadar uzanan bulut denizi
        d = DMIN + Math.pow(r(), 1.35) * (DMAX - DMIN);
        s = 1.4 + r() * 2.4;
        // bulutun görünen tepesi ≈ y - 0.21·s → hep ufkun altında kalsın
        y = .21 * s + .03 + Math.pow(r(), 1.6) * .32 + (d < 2.2 ? .1 : 0);
      } else {                    // gökyüzünde seyrek, ince bulutlar
        d = 6 + r() * 9; y = -.9 + r() * .55; s = 1 + r() * 1.8; a = .32;
      }
      clouds.push({ x: r(), y, d, s, a, t: TEXTURES[Math.floor(r() * TEXTURES.length)] });
    }
    clouds.sort((p, q) => q.d - p.d);   // uzaktan yakına

    let W = 0, H = 0;
    function resize() {
      W = back.clientWidth; H = back.clientHeight;
      const DPR = Math.min(devicePixelRatio || 1, 1.5);
      for (const c of [back, front]) {
        if (!c) continue;
        c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
        c.getContext('2d').setTransform(DPR, 0, 0, DPR, 0, 0);
      }
    }
    resize();
    addEventListener('resize', resize);

    // draw(t, kameraX, kameraY, önBulutSınırı, ekKayma)
    function draw(t, camX = 0, camY = 0, splitD = 0, extra = 0) {
      bctx.clearRect(0, 0, W, H);
      if (fctx) fctx.clearRect(0, 0, W, H);
      const F = H * .8, hz = H * horizon;
      const travel = t * speed + extra;
      for (const c of clouds) {
        const d = c.d, sc = F / d;
        const w = c.s * sc, h = w * .5;
        // bu derinlikte ekranı kaplayan dünya genişliği + bulut payı → sarma aralığı
        const span = (W + w * 1.2) / sc;
        let wx = (c.x * span - travel - camX) % span;
        if (wx < 0) wx += span;
        const sx = wx * sc - w * .6;   // bulut merkezi: -0.6w … W+0.6w
        const sy = hz + (c.y - camY) * sc;
        if (sy - h * .62 > H || sy + h * .4 < 0) continue;
        let al = c.a * clamp((DMAX - d) / 4);
        if (al <= .01) continue;
        let ctx = bctx;
        if (fctx && d < splitD) { ctx = fctx; al *= frontAlpha; }
        ctx.globalAlpha = al;
        ctx.drawImage(c.t, sx - w / 2, sy - h * .62, w, h);
      }
      bctx.globalAlpha = 1; if (fctx) fctx.globalAlpha = 1;
    }
    return { draw, resize };
  };

  /* ---------------- Menü (tüm sayfalar) ---------------- */
  window.initMenu = function () {
    const body = document.body;
    const btn = document.getElementById('menuBtn'), menu = document.getElementById('menu');
    if (!btn || !menu) return;
    const set = open => {
      body.classList.toggle('menu-open', open);
      btn.setAttribute('aria-expanded', open); menu.setAttribute('aria-hidden', !open);
    };
    btn.addEventListener('click', () => set(!body.classList.contains('menu-open')));
    addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => set(false)));
  };

  window.SKY_REDUCED = reduced;
})();

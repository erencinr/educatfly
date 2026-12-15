/* =========================================================
   EducatFLY — Atölye / kulüp sayfaları
   Üstte bulutların aktığı gökyüzü + süzülen ürün, altında içerik.
   ========================================================= */
(() => {
  'use strict';
  const body = document.body;
  const reduced = window.SKY_REDUCED;
  initMenu();

  const hero = document.getElementById('phero');
  const sky = createSky(hero.querySelector('.sky--back'), hero.querySelector('.sky--front'), { horizon: .62 });
  const img = document.getElementById('pheroImg');
  // Kodla çizilen modeller: kahraman alanı + "sıradaki atölye" + kulüp kartları
  const models = MODELS.mountAll();

  // Giriş perdesi
  const veil = document.getElementById('veil');
  requestAnimationFrame(() => requestAnimationFrame(() => { veil.classList.remove('is-on'); body.classList.add('is-ready'); }));
  addEventListener('pageshow', e => { if (e.persisted) veil.classList.remove('is-on'); });

  let mx = 0, my = 0, tmx = 0, tmy = 0;
  if (matchMedia('(pointer: fine)').matches) {
    addEventListener('mousemove', e => { tmx = (e.clientX / innerWidth - .5) * 2; tmy = (e.clientY / innerHeight - .5) * 2; });
  }

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(hero);

  const t0 = performance.now();
  const rocket = body.dataset.key === 'roket';
  function frame(now) {
    const tt = (now - t0) / 1000;
    for (const m of models) m.tick(tt);
    if (visible) {
      const t = tt;
      mx += (tmx - mx) * .05; my += (tmy - my) * .05;
      const sy = Math.min(scrollY, innerHeight);
      sky.draw(t, mx * .25, my * .05 + sy / innerHeight * .35, img ? 1.45 : 0);
      if (img) {
        const k = reduced ? 0 : 1;
        const intro = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.6), 3);
        const bob = Math.sin(t * 1.1) * 12 * k;
        const roll = Math.sin(t * .7) * 2 * k;
        const lift = rocket ? -sy * .5 : -sy * .25;
        img.style.transform = `translate3d(${(-mx * 22).toFixed(1)}px, ${(bob - my * 12 + lift + (1 - intro) * 120).toFixed(1)}px, 0) rotate(${(roll + mx * 3).toFixed(2)}deg) scale(${(.7 + .3 * intro).toFixed(3)})`;
        img.style.opacity = intro.toFixed(3);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Kaydırınca üst bar buzlu arka plan alır
  const onScroll = () => body.classList.toggle('is-scrolled', scrollY > innerHeight * .6);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // İçerik görünürken belirsin
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // Sıradaki atölyeye geçiş perdesi
  document.querySelectorAll('a[href$=".html"], a[href^="index.html"], a[href*=".html#"]').forEach(a => {
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || a.target) return;
      const href = a.getAttribute('href');
      const here = location.pathname.split('/').pop() || 'index.html';
      if (href.startsWith(here + '#')) return;
      e.preventDefault();
      veil.classList.add('is-on');
      setTimeout(() => { location.href = href; }, reduced ? 0 : 450);
    });
  });
})();

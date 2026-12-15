/* =========================================================
   EducatFLY — Kodla çizilen ürün modelleri (SVG)
   Küçük bir 3B → 2B izdüşüm motoru: parçalar dünya koordinatında
   tanımlanır, eğik bakış açısından SVG'ye çizilir.
   Pervaneler her karede gerçekten 3B döner.

   Kullanım:  const m = MODELS.mount(kapsayıcı, 'codrone'); m.tick(saniye)
   Modeller: ucak · codrone · diy · roket
   ========================================================= */
(() => {
  'use strict';
  let UID = 0;
  const TAU = Math.PI * 2;
  const f = n => (Math.round(n * 10) / 10).toString();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- İzdüşüm ---------------- */
  // yaw: model etrafında dönüş, elev: bakış yüksekliği (0 = yandan, 90 = tepeden)
  function View(yawDeg, elevDeg, scale) {
    const a = yawDeg * Math.PI / 180, e = elevDeg * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
    const B = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    const grow = (x, y) => {
      if (x < B.x0) B.x0 = x; if (x > B.x1) B.x1 = x;
      if (y < B.y0) B.y0 = y; if (y > B.y1) B.y1 = y;
    };
    // [ekranX, ekranY, derinlik(büyük = uzak)]
    const p = (x, y, z) => {
      const xr = x * ca - y * sa, yr = x * sa + y * ca;
      return [xr * scale, (-z * ce - yr * se) * scale, yr * ce - z * se];
    };
    const P = (x, y, z) => { const q = p(x, y, z); grow(q[0], q[1]); return q; };
    return { p, P, B, grow, se, scale };
  }

  // Pervane kanadı (yerel: r = yarıçap oranı, s = genişlik oranı)
  const BLADE = [[.1, .42], [.3, .95], [.6, .88], [.88, .55], [1, .12], [.97, -.28], [.7, -.5], [.35, -.62], [.1, -.4]];

  class Builder {
    constructor(V) { this.V = V; this.items = []; this.props = []; this.defs = ''; this.u = 'm' + (++UID); }
    add(d, s) { this.items.push({ d, s }); }
    pts(q) { return q.map(p => f(p[0]) + ',' + f(p[1])).join(' '); }
    poly(list, attrs, d) {
      const q = list.map(p => this.V.P(...p));
      this.add(d ?? q.reduce((a, b) => a + b[2], 0) / q.length, `<polygon points="${this.pts(q)}" ${attrs}/>`);
    }
    line(a, b, color, w, d, extra = '') {
      const A = this.V.P(...a), C = this.V.P(...b), sw = w * this.V.scale;
      this.V.grow(A[0] - sw / 2, A[1] - sw / 2); this.V.grow(C[0] + sw / 2, C[1] + sw / 2);
      this.add(d ?? (A[2] + C[2]) / 2, `<line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(C[0])}" y2="${f(C[1])}" stroke="${color}" stroke-width="${f(sw)}" stroke-linecap="round" ${extra}/>`);
    }
    ellH(c, r, attrs, d) {               // yatay daire → elips
      const V = this.V, C = V.P(...c), rx = r * V.scale, ry = r * V.se * V.scale;
      V.grow(C[0] - rx, C[1] - ry); V.grow(C[0] + rx, C[1] + ry);
      this.add(d ?? C[2], `<ellipse cx="${f(C[0])}" cy="${f(C[1])}" rx="${f(rx)}" ry="${f(ry)}" ${attrs}/>`);
    }
    ringH(c, r, stroke, w) {             // koruma halkası: arka yarı + ön yarı ayrı derinlikte
      const V = this.V, C = V.P(...c), rx = r * V.scale, ry = r * V.se * V.scale, sw = w * V.scale;
      V.grow(C[0] - rx - sw, C[1] - ry - sw); V.grow(C[0] + rx + sw, C[1] + ry + sw);
      const L = `${f(C[0] - rx)},${f(C[1])}`, R = `${f(C[0] + rx)},${f(C[1])}`;
      const st = `fill="none" stroke="${stroke}" stroke-width="${f(sw)}" stroke-linecap="round"`;
      this.add(C[2] + r * .6, `<path d="M${L} A${f(rx)},${f(ry)} 0 0 1 ${R}" ${st}/>`);
      this.add(C[2] - r * .6, `<path d="M${R} A${f(rx)},${f(ry)} 0 0 1 ${L}" ${st}/>`);
    }
    cylV(x, y, z0, z1, r, side, top, d) {   // dikey silindir (motor, gövde)
      const V = this.V, T = V.P(x, y, z1), Bm = V.P(x, y, z0);
      const rx = r * V.scale, ry = r * V.se * V.scale;
      V.grow(Bm[0] - rx, Bm[1] + ry); V.grow(T[0] + rx, T[1] - ry);
      const s = `<path d="M${f(T[0] - rx)},${f(T[1])} L${f(Bm[0] - rx)},${f(Bm[1])} A${f(rx)},${f(ry)} 0 0 0 ${f(Bm[0] + rx)},${f(Bm[1])} L${f(T[0] + rx)},${f(T[1])} Z" fill="${side}"/>` +
        `<ellipse cx="${f(T[0])}" cy="${f(T[1])}" rx="${f(rx)}" ry="${f(ry)}" fill="${top}"/>`;
      this.add(d ?? V.p(x, y, (z0 + z1) / 2)[2], s);
    }
    // Pervane: axis 'z' (drone, yatay) ya da 'x' (uçak burnu, dikey)
    prop(c, axis, R, w, color, dir, rps, d, blur = color, blurOp = .13) {
      const V = this.V, i = this.props.length;
      const disc = [];
      for (let k = 0; k < 28; k++) {
        const a = k / 28 * TAU, ca = Math.cos(a) * R, sa = Math.sin(a) * R;
        disc.push(axis === 'z' ? V.P(c[0] + ca, c[1] + sa, c[2]) : V.P(c[0], c[1] + ca, c[2] + sa));
      }
      const dd = d ?? V.p(...c)[2];
      this.add(dd + .001, `<polygon points="${this.pts(disc)}" fill="${blur}" opacity="${blurOp}"/>`);
      this.add(dd, `<path data-p="${i}" fill="${color}"/>`);
      const H = V.p(...c);
      this.add(dd - .001, `<circle cx="${f(H[0])}" cy="${f(H[1])}" r="${f(R * .09 * V.scale)}" fill="#2a2c31"/>`);
      this.props.push({ c, axis, R, w, dir, rps, phase: (i * 1.3) % TAU });
    }
    propPath(pr, th) {
      const V = this.V; let d = '';
      for (const k of [0, Math.PI]) {
        const a = th + k, ca = Math.cos(a), sa = Math.sin(a);
        const q = BLADE.map(([r, s]) => {
          const u = r * pr.R, v = s * pr.w;
          const A = u * ca - v * sa, Bv = u * sa + v * ca;
          return pr.axis === 'z' ? V.p(pr.c[0] + A, pr.c[1] + Bv, pr.c[2]) : V.p(pr.c[0], pr.c[1] + A, pr.c[2] + Bv);
        });
        d += 'M' + q.map(p => f(p[0]) + ',' + f(p[1])).join('L') + 'Z';
      }
      return d;
    }
    finish(pad = 6) {
      const B = this.V.B, x = B.x0 - pad, y = B.y0 - pad, w = B.x1 - B.x0 + pad * 2, h = B.y1 - B.y0 + pad * 2;
      const body = this.items.sort((a, b) => b.d - a.d).map(i => i.s).join('');
      const svg = `<svg class="model" xmlns="http://www.w3.org/2000/svg" viewBox="${f(x)} ${f(y)} ${f(w)} ${f(h)}" aria-hidden="true" focusable="false"><defs>${this.defs}</defs>${body}</svg>`;
      const self = this;
      return {
        svg, ar: h / w,
        bind(root) {
          const paths = [...root.querySelectorAll('[data-p]')];
          return t => {
            for (let i = 0; i < self.props.length; i++) {
              const pr = self.props[i];
              const th = pr.phase + (reduced ? 0 : pr.dir * pr.rps * TAU * t);
              paths[i].setAttribute('d', self.propPath(pr, th));
            }
          };
        }
      };
    }
  }

  /* ---------------- Kodlanabilir drone (koruma halkalı mini drone) ---------------- */
  function codrone() {
    const V = View(28, 38, 100), b = new Builder(V), u = b.u;
    b.defs = `
      <radialGradient id="${u}-dome" cx="45%" cy="38%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#dcefff"/><stop offset="1" stop-color="#6fb6f2"/></radialGradient>
      <linearGradient id="${u}-shell" x1="0" x2="1"><stop offset="0" stop-color="#22262c"/><stop offset=".45" stop-color="#4a5059"/><stop offset="1" stop-color="#1c1f24"/></linearGradient>`;
    const M = .55;
    for (const [mx, my] of [[M, M], [M, -M], [-M, M], [-M, -M]]) {
      b.line([mx * .45, my * .45, .07], [mx, my, .07], '#2c3036', .085);
      b.ringH([mx, my, .12], .34, '#3a3f47', .045);
      b.line([mx * .62, my * .62, .1], [mx * .72, my * .72, .12], '#3a3f47', .04);    // halka bağlantısı
      b.cylV(mx, my, 0, .13, .065, '#1f2227', '#575d66');
      const front = mx > 0;
      b.prop([mx, my, .155], 'z', .27, .055, front ? '#e8473c' : '#7c838c', mx * my > 0 ? 1 : -1, 2.4, V.p(mx, my, .155)[2] - .02);
    }
    b.cylV(0, 0, .01, .16, .3, `url(#${u}-shell)`, '#434953');
    b.ellH([0, 0, .165], .235, `fill="url(#${u}-dome)" stroke="#9fd2ff" stroke-width="2.4"`, V.p(0, 0, .16)[2] - .05);
    b.ellH([.24, 0, .06], .05, 'fill="#ffb347" opacity=".95"', V.p(.3, 0, .06)[2]);     // ön LED
    return b.finish();
  }

  /* ---------------- Kendin yap drone (X çerçeve) ---------------- */
  function diy() {
    const V = View(25, 32, 100), b = new Builder(V);
    const M = .52;
    const oct = (r, z) => Array.from({ length: 8 }, (_, k) => { const a = (k + .5) / 8 * TAU; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
    for (const [mx, my] of [[M, M], [M, -M], [-M, M], [-M, -M]]) {
      const red = mx > 0;
      const out = red ? '#7d1219' : '#b3b7be', fill = red ? '#d0242e' : '#f3f3f1';
      const s = [mx * .3, my * .3, .07], e = [mx, my, .07];
      b.line(s, e, out, .1); b.line(s, e, fill, .072, V.p(mx * .65, my * .65, .07)[2] - .001);
      b.line([mx * .66, my * .66, .05], [mx * .74, my * .74, -.2], fill, .035);                     // iniş ayağı
      b.line([mx * .62, my * .62, -.2], [mx * .86, my * .86, -.2], out, .03);
      b.cylV(mx, my, .07, .17, .055, '#1d1f23', '#a7adb5');
      b.prop([mx, my, .2], 'z', .38, .055, '#1c1d21', mx * my > 0 ? 1 : -1, 2, V.p(mx, my, .2)[2] - .02, '#ffffff', .28);
    }
    b.poly(oct(.21, .03), 'fill="#17181b" stroke="#2c2e33" stroke-width="1.2"');
    b.poly(oct(.18, .12), 'fill="#1f2125" stroke="#3a3d43" stroke-width="1.2"');
    b.poly([[-.07, -.07, .15], [.07, -.07, .15], [.07, .07, .15], [-.07, .07, .15]], 'fill="#2d3036" stroke="#4b4f56" stroke-width="1"');
    b.ellH([.1, .08, .14], .018, 'fill="#3ee07c"', V.p(0, 0, .12)[2] - .1);
    b.ellH([.1, -.08, .14], .018, 'fill="#4aa8ff"', V.p(0, 0, .12)[2] - .1);
    b.ellH([-.1, 0, .14], .02, 'fill="#e3a83f"', V.p(0, 0, .12)[2] - .1);
    return b.finish();
  }

  /* ---------------- Lastik motorlu serbest uçuş model uçak ---------------- */
  function ucak() {
    const V = View(212, 33, 100), b = new Builder(V);
    let o = 100;                                     // elle sıralama (uzaktan yakına)
    const balsa = '#ddb47a', balsaD = '#a97d47', red = '#e0392b', white = '#fbfbf8', edge = '#c4c9d0';
    // lastik
    b.add(o--, '');
    const rb = [[.7, 0, -.035], [-.1, 0, -.085], [-.95, 0, -.035]].map(p => V.P(...p));
    b.add(o--, `<path d="M${f(rb[0][0])},${f(rb[0][1])} Q${f(rb[1][0])},${f(rb[1][1])} ${f(rb[2][0])},${f(rb[2][1])}" fill="none" stroke="#7a4a2a" stroke-width="1.6"/>`);
    // yatay kuyruk
    b.poly([[-1.06, -.4, .03], [-1.06, .4, .03], [-1.3, .42, .03], [-1.34, .2, .03], [-1.34, -.2, .03], [-1.3, -.42, .03]], `fill="${white}" stroke="${edge}" stroke-width="1"`, o--);
    b.poly([[-1.2, -.38, .031], [-1.2, .38, .031], [-1.24, .39, .031], [-1.24, -.39, .031]], `fill="${red}"`, o--);
    // gövde çubuğu
    b.line([-1.4, 0, 0], [.8, 0, 0], balsaD, .06, o--);
    b.line([-1.4, 0, 0], [.8, 0, 0], balsa, .042, o--);
    // dikey kuyruk
    b.poly([[-1.12, 0, .03], [-1.38, 0, .03], [-1.4, 0, .36], [-1.27, 0, .38]], `fill="${white}" stroke="${edge}" stroke-width="1"`, o--);
    const dot = V.P(-1.3, 0, .27);
    b.add(o--, `<circle cx="${f(dot[0])}" cy="${f(dot[1])}" r="${f(V.scale * .045)}" fill="${red}"/>`);
    // kanat oturağı
    b.poly([[.14, 0, 0], [-.08, 0, 0], [-.06, 0, .05], [.12, 0, .05]], `fill="${balsa}" stroke="${balsaD}" stroke-width="1"`, o--);
    // kanat: orta panel + uçlarda yukarı kalkan dış paneller
    const LE = y => (Math.abs(y) <= .62 ? .22 : .22 - (Math.abs(y) - .62) * .12);
    const TE = y => (Math.abs(y) <= .62 ? -.14 : -.14 + (Math.abs(y) - .62) * .2);
    const Z = y => (Math.abs(y) <= .62 ? .05 + Math.abs(y) * .03 : .0686 + (Math.abs(y) - .62) * .3);
    const at = (y, t) => [LE(y) + (TE(y) - LE(y)) * t, y, Z(y)];
    const panel = (y0, y1) => [at(y0, 0), at(y1, 0), at(y1, 1), at(y0, 1)];
    const stripe = (y0, y1, t0, t1) => [at(y0, t0), at(y1, t0), at(y1, t1), at(y0, t1)];
    const W = `fill="${white}" stroke="${edge}" stroke-width="1" stroke-linejoin="round"`;
    for (const [y0, y1] of [[-1.12, -.62], [-.62, 0], [0, .62], [.62, 1.12]]) {
      b.poly(panel(y0, y1), W, o--);
      b.poly(stripe(y0, y1, .58, .66), `fill="${red}"`, o--);
      b.poly(stripe(y0, y1, .74, .79), `fill="${red}"`, o--);
    }
    // kök şerit (ok başı)
    b.poly([at(-.2, .1), at(0, .35), at(.2, .1), at(.2, .2), at(0, .45), at(-.2, .2)], `fill="${red}"`, o--);
    // burun yatağı + pervane
    b.line([.74, 0, 0], [.86, 0, 0], '#b8271d', .09, o--);
    b.prop([.9, 0, 0], 'x', .36, .07, red, 1, 2.6, o--);
    return b.finish(8);
  }

  /* ---------------- Model roket (2B, alev + duman izi) ---------------- */
  function roket() {
    const u = 'm' + (++UID), N = 14;
    const svg = `<svg class="model" xmlns="http://www.w3.org/2000/svg" viewBox="-210 -232 370 580" aria-hidden="true" focusable="false" style="overflow:visible">
      <defs>
        <linearGradient id="${u}-body" x1="0" x2="1"><stop offset="0" stop-color="#b7bcc4"/><stop offset=".38" stop-color="#ffffff"/><stop offset=".7" stop-color="#eceef1"/><stop offset="1" stop-color="#a3a9b2"/></linearGradient>
        <linearGradient id="${u}-red" x1="0" x2="1"><stop offset="0" stop-color="#8f1712"/><stop offset=".4" stop-color="#ff5c49"/><stop offset=".72" stop-color="#df332a"/><stop offset="1" stop-color="#851410"/></linearGradient>
        <linearGradient id="${u}-flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c8"/><stop offset=".35" stop-color="#ffc23d"/><stop offset=".75" stop-color="#ff6a1f" stop-opacity=".8"/><stop offset="1" stop-color="#ff4a12" stop-opacity="0"/></linearGradient>
        <radialGradient id="${u}-smoke"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".6" stop-color="#f1f4f9" stop-opacity=".6"/><stop offset="1" stop-color="#e6ebf3" stop-opacity="0"/></radialGradient>
      </defs>
      <g transform="rotate(25)">
        <g class="smoke">${Array.from({ length: N }, () => `<circle r="0" fill="url(#${u}-smoke)"/>`).join('')}</g>
        <g class="flame"><path d="M-13,138 Q0,215 13,138 Z" fill="url(#${u}-flame)"/><path d="M-7,138 Q0,180 7,138 Z" fill="#fffbe6"/></g>
        <rect x="-11" y="128" width="22" height="12" rx="2" fill="#3a3d44"/>
        <path d="M-20,62 L-58,128 L-58,142 L-20,130 Z" fill="url(#${u}-red)"/>
        <path d="M20,62 L58,128 L58,142 L20,130 Z" fill="url(#${u}-red)"/>
        <rect x="-20" y="-130" width="40" height="262" rx="3" fill="url(#${u}-body)"/>
        <rect x="-20" y="-24" width="40" height="7" fill="url(#${u}-red)" opacity=".9"/>
        <path d="M-6,70 L-6,150 L6,150 L6,70 Z" fill="url(#${u}-red)"/>
        <path d="M-20,-130 C-20,-170 -8,-205 0,-216 C8,-205 20,-170 20,-130 Z" fill="url(#${u}-red)"/>
        <rect x="21" y="-40" width="5" height="26" rx="2" fill="#c9cdd3"/>
      </g>
    </svg>`;
    return {
      svg, ar: 580 / 370,
      bind(root) {
        const puffs = [...root.querySelectorAll('.smoke circle')], flame = root.querySelector('.flame');
        return t => {
          for (let i = 0; i < N; i++) {
            const a = reduced ? i / N : ((t * .7 + i / N) % 1);
            const c = puffs[i];
            c.setAttribute('cx', f(Math.sin(i * 2.1 + a * 3) * a * 18));
            c.setAttribute('cy', f(160 + a * 180));
            c.setAttribute('r', f(8 + a * 30));
            c.setAttribute('opacity', (Math.pow(1 - a, 1.4) * .9).toFixed(2));
          }
          const fl = reduced ? 1 : .85 + Math.sin(t * 31) * .08 + Math.sin(t * 17) * .07;
          flame.setAttribute('transform', `translate(0 138) scale(1 ${fl.toFixed(3)}) translate(0 -138)`);
        };
      }
    };
  }

  // Fotoğrafın koordinatlarında dış hat. JPEG'e ve baskı desenlerine dokunma.
  function f3p() {
    const id = 'f3p-' + UID++;
    const svg = `<svg class="model" viewBox="345 580 1100 1270" aria-hidden="true">
      <defs>
        <clipPath id="${id}-body">
          <path d="M859 613 L874 613 875 626 884 627 885 640 900 641 911 648
            Q945 647 947 678 L951 802 1299 868 1309 848 Q1314 845 1317 869
            Q1365 888 1390 956 L1394 955 Q1415 1024 1421 1084 Q1423 1093 1415 1094
            L949 1152 Q937 1303 949 1498 L1070 1540 1107 1551
            Q1134 1558 1156 1656 Q1163 1680 1150 1684 L958 1705
            Q966 1784 958 1829 L846 1822 Q837 1820 847 1699
            L676 1660 Q663 1659 669 1615 Q678 1540 695 1538 L727 1529 741 1579
            741 1526 845 1495 859 1488 Q848 1322 824 1155
            L384 1086 Q369 1085 371 1065 L384 956 389 952 Q399 909 438 876
            L448 849 458 870 794 802 787 684 Q786 650 815 650 L838 648
            853 644 850 628 859 627 Z"/>
        </clipPath>
        <path id="${id}-blade" d="M-5 -10 Q50 -32 138 -12 Q149 -7 140 3 Q78 23 8 10 L5 10 Q-50 32 -138 12 Q-149 7 -140 -3 Q-78 -23 -8 -10Z"/>
      </defs>
      <path d="M854 1429L745 1526 M942 1355L1058 1536" fill="none" stroke="#423d39" stroke-width="2.2"/>
      <image href="f3p.jpeg" width="1536" height="2048" clip-path="url(#${id}-body)"/>
      <g transform="translate(866 613) rotate(-2) scale(1 .14)" fill="#181716">
        <circle r="144" opacity=".13"/>
        <g class="f3p-prop">
          <use href="#${id}-blade" transform="rotate(-30)" opacity=".16"/>
          <use href="#${id}-blade" transform="rotate(-15)" opacity=".35"/>
          <use href="#${id}-blade" opacity=".94"/>
        </g>
      </g>
      <ellipse cx="866" cy="613" rx="14" ry="6" fill="#171717"/>
    </svg>`;
    return { svg, ar: 1270 / 1100, bind(root) {
      const prop = root.querySelector('.f3p-prop');
      return t => {
        if (!reduced) prop.setAttribute('transform', 'rotate(' + (t * 1620 % 360) + ')');
      };
    }};
  }

  const BUILD = { f3p, ucak, codrone, diy, roket };

  window.MODELS = {
    mount(el, key) {
      const m = BUILD[key]();
      el.innerHTML = m.svg;
      const tick = m.bind(el);
      tick(0);
      return { ar: m.ar, tick };
    },
    // sayfadaki tüm [data-model] kapsayıcılarını kur
    mountAll(root = document) {
      return [...root.querySelectorAll('[data-model]')].map(el => ({ el, ...this.mount(el, el.dataset.model) }));
    }
  };
})();

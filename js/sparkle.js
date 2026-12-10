// Ambient gold glitter + tap sparkles. Cheap: ~30fps (less on low-end phones), paused when hidden or in the book.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce) {
  const cv = document.createElement('canvas');
  cv.id = 'sparkle';
  document.body.prepend(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, ps = [];
  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  // one pre-painted soft halo, stamped per particle (far cheaper than a gradient per particle per frame)
  const halo = document.createElement('canvas'); halo.width = halo.height = 64;
  { const g = halo.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,240,.55)'); gr.addColorStop(1, 'rgba(255,230,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const COLS = ['255,255,255', '255,240,170', '255,214,70', '255,201,40', '255,236,150'];
  const HCOLS = ['255,150,175', '255,196,120', '255,170,150'];
  const make = () => ({
    x: Math.random() * W, y: Math.random() * H,
    r: 1.4 + Math.random() * 3.4, star: Math.random() < 0.45,
    vx: (Math.random() - 0.5) * 0.12, vy: -0.05 - Math.random() * 0.15,
    ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 1.6,
    c: COLS[(Math.random() * COLS.length) | 0], heart: false,
  });
  const makeP = () => {
    const p = make();
    if (Math.random() < 0.1) { p.heart = true; p.c = HCOLS[(Math.random() * HCOLS.length) | 0]; p.r = 3 + Math.random() * 2.5; p.vy = -0.18 - Math.random() * 0.18; }
    return p;
  };
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.5 : 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = lowEnd ? Math.max(30, Math.min(48, Math.round(W * H / 9000))) : Math.max(45, Math.min(80, Math.round(W * H / 6000)));
    ps = Array.from({ length: n }, makeP);
  }
  function star(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2.4);
    ctx.quadraticCurveTo(x, y, x + r * 2.4, y);
    ctx.quadraticCurveTo(x, y, x, y + r * 2.4);
    ctx.quadraticCurveTo(x, y, x - r * 2.4, y);
    ctx.quadraticCurveTo(x, y, x, y - r * 2.4);
    ctx.fill();
  }
  function heart(x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.8, y - s * 1.3, x, y - s * 0.4);
    ctx.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
    ctx.fill();
  }
  let last = 0, raf = 0;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < (lowEnd ? 45 : 33)) return;
    if (document.body.classList.contains('book-full')) return;
    last = t;
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
      const a = 0.5 + 0.5 * Math.sin(t / 1000 * p.sp + p.ph);
      // soft warm halo first, then a bright core: reads as real glitter on black
      ctx.globalAlpha = a; ctx.drawImage(halo, p.x - p.r * 4.5, p.y - p.r * 4.5, p.r * 9, p.r * 9); ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(${p.c},${Math.min(1, 0.35 + a).toFixed(2)})`;
      if (p.heart) heart(p.x + Math.sin(t / 900 + p.ph) * 4, p.y, p.r * (0.75 + a * 0.35));
      else if (p.star) star(p.x, p.y, p.r * (0.5 + a * 0.6));
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.6, 0, 6.28); ctx.fill(); }
    }
  }
  const start = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else start();
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 150); });
  resize(); start();

  addEventListener('pointerdown', (e) => {
    const t = e.target.closest && e.target.closest('.btn, .dc, .masthead-title');
    if (!t) return;
    const love = !!t.closest('.masthead-title') || t.matches('.btn');
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('span');
      const h = love && i < 2;
      s.className = h ? 'sp-pop sp-heart' : 'sp-pop'; s.textContent = h ? '♥' : '✦';
      const a = Math.random() * 6.28, d = 24 + Math.random() * 26;
      s.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px`;
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 750);
    }
  }, { passive: true });

  // every ~25-40s a single heart drifts up the page
  const drift = () => {
    setTimeout(() => {
      if (!document.hidden) {
        const s = document.createElement('span');
        s.className = 'sp-float'; s.textContent = '♥';
        s.style.cssText = `left:${10 + Math.random() * 80}%;--dx:${(Math.random() - 0.5) * 80}px`;
        document.body.appendChild(s);
        setTimeout(() => s.remove(), 9500);
      }
      drift();
    }, 25000 + Math.random() * 15000);
  };
  drift();
}

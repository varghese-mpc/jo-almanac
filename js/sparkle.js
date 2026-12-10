// Ambient gold glitter + tap sparkles. Cheap: ~30fps, paused when hidden.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce) {
  const cv = document.createElement('canvas');
  cv.id = 'sparkle';
  document.body.prepend(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, ps = [];
  const COLS = ['255,255,255', '255,252,225', '255,255,255', '255,236,150'];
  const make = () => ({
    x: Math.random() * W, y: Math.random() * H,
    r: 1.4 + Math.random() * 3.4, star: Math.random() < 0.45,
    vx: (Math.random() - 0.5) * 0.12, vy: -0.05 - Math.random() * 0.15,
    ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 1.6,
    c: COLS[(Math.random() * COLS.length) | 0],
  });
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(55, Math.min(120, Math.round(W * H / 4500)));
    ps = Array.from({ length: n }, make);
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
  let last = 0, raf = 0;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return;
    last = t;
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
      const a = 0.5 + 0.5 * Math.sin(t / 1000 * p.sp + p.ph);
      // soft warm halo first, then a bright core: reads as real glitter on saffron
      const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4.5);
      halo.addColorStop(0, `rgba(255,255,240,${(a * 0.55).toFixed(2)})`);
      halo.addColorStop(1, 'rgba(255,230,120,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4.5, 0, 6.28); ctx.fill();
      ctx.fillStyle = `rgba(${p.c},${Math.min(1, 0.35 + a).toFixed(2)})`;
      if (p.star) star(p.x, p.y, p.r * (0.5 + a * 0.6));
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
    if (!e.target.closest || !e.target.closest('.btn, .dc')) return;
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('span');
      s.className = 'sp-pop'; s.textContent = '✦';
      const a = Math.random() * 6.28, d = 24 + Math.random() * 26;
      s.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px`;
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 750);
    }
  }, { passive: true });
}

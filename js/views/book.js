// The full-screen flipbook reader for the private gift book (#/book).
import { esc, $ } from '../ui.js';

const LIB = 'https://cdn.jsdelivr.net/npm/page-flip@2.0.7/dist/js/page-flip.browser.js';
const LAST_KEY = 'almanac-book-page';

let libPromise = null;
function loadLib() {
  if (window.St?.PageFlip) return Promise.resolve();
  return (libPromise ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = LIB; s.onload = res;
    s.onerror = () => { libPromise = null; rej(new Error('Could not load the page-turning library')); };
    document.head.append(s);
  }));
}

// Full-screen zoom viewer: pinch to zoom, drag to pan, double-tap toggles 2.5x.
function zoomViewer(url, title = '') {
  const root = document.createElement('div');
  root.className = 'zv';
  root.innerHTML = `<img src="${esc(url)}" alt="${esc(title)}" draggable="false"><button class="bk-close" aria-label="Close zoom">✕</button>`;
  const img = $('img', root);
  document.body.append(root);
  let s = 1, tx = 0, ty = 0;
  const ptrs = new Map();
  let pinch = null, pan = null, lastTap = 0, lastXY = [0, 0];
  const MAX = 6;
  const apply = () => {
    const r = img.getBoundingClientRect();
    const bw = r.width / (img._s || 1) * s, bh = r.height / (img._s || 1) * s;
    const mx = Math.max(0, (bw - innerWidth) / 2), my = Math.max(0, (bh - innerHeight) / 2);
    tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
    img._s = s;
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
  };
  const zoomAt = (ns, px, py) => { // px/py relative to screen centre
    ns = Math.max(1, Math.min(MAX, ns));
    tx = px - (px - tx) * (ns / s); ty = py - (py - ty) * (ns / s);
    s = ns; if (s === 1) { tx = 0; ty = 0; }
    apply();
  };
  const rel = e => [e.clientX - innerWidth / 2, e.clientY - innerHeight / 2];
  const dist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const [a, b] = [...ptrs.values()]; return [(a.x + b.x) / 2 - innerWidth / 2, (a.y + b.y) / 2 - innerHeight / 2]; };
  root.addEventListener('pointerdown', e => {
    if (e.target.closest('.bk-close')) return;
    try { root.setPointerCapture(e.pointerId); } catch {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { pinch = { d: dist(), s }; pan = null; }
    else if (ptrs.size === 1) { pan = { x: e.clientX, y: e.clientY, tx, ty, moved: 0 }; lastXY = [e.clientX, e.clientY]; }
  });
  root.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size >= 2) { const [mx, my] = mid(); zoomAt(pinch.s * dist() / pinch.d, mx, my); }
    else if (pan) {
      pan.moved = Math.max(pan.moved, Math.hypot(e.clientX - pan.x, e.clientY - pan.y));
      if (s > 1) { tx = pan.tx + e.clientX - pan.x; ty = pan.ty + e.clientY - pan.y; apply(); }
    }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 1) { const [p] = [...ptrs.values()]; pan = { x: p.x, y: p.y, tx, ty, moved: 99 }; return; }
    if (ptrs.size === 0 && pan && pan.moved < 8 && e.type === 'pointerup') {
      const now = Date.now();
      if (now - lastTap < 320) { const [px, py] = rel(e); zoomAt(s > 1.05 ? 1 : 2.5, px, py); lastTap = 0; }
      else lastTap = now;
    }
    if (!ptrs.size) pan = null;
  };
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', up);
  root.addEventListener('wheel', e => { e.preventDefault(); const [px, py] = rel(e); zoomAt(s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), px, py); }, { passive: false });
  const close = () => { document.removeEventListener('keydown', onKey, true); root.remove(); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  $('.bk-close', root).onclick = close;
  return close;
}

export async function render(el, { db, gift }) {
  document.body.classList.add('book-full'); // hides masthead + tabs; removed in cleanup
  el.classList.remove('view-enter'); // a transform on an ancestor would break position:fixed
  const stop = () => document.body.classList.remove('book-full');
  const leave = () => {
    if (gift?.pending) return gift.finish(); // first close of the birthday gift
    const prev = sessionStorage.getItem('almanac-prev');
    location.hash = prev && prev !== '#/book' ? prev : '#/treasure';
  };
  const closeBtn = '<button class="bk-close" aria-label="Close the book">✕</button>';

  const row = await db.get('records', 'book');
  const paths = row?.data?.pages || [];
  if (!paths.length) {
    el.innerHTML = `<div class="bk-wrap">${closeBtn}<div class="empty"><p>The book hasn't been placed on the shelf yet.</p></div></div>`;
    $('.bk-close', el).onclick = leave;
    return stop;
  }
  const urls = await Promise.all(paths.map(p => db.bookUrl(p)));
  // Fully load + decode every page before the book exists, so no flip ever waits on an image.
  const imgs = await Promise.all(urls.map(u => { const i = new Image(); i.draggable = false; i.src = u; return (i.decode ? i.decode() : Promise.resolve()).catch(() => {}).then(() => i); }));
  const size = { w: imgs[0].naturalWidth || 3, h: imgs[0].naturalHeight || 4 };
  const N = urls.length;
  let start = parseInt(localStorage.getItem(LAST_KEY) || '0', 10);
  if (!(start >= 0 && start < N)) start = 0;

  el.innerHTML = `
    <div class="bk-wrap">
      ${closeBtn}<button class="bk-zoom" aria-label="Zoom the page">🔍</button>
      <div class="bk-stage"><div class="bk-book"></div></div>
      <span class="bk-count" id="bk-count">${start + 1} / ${N}</span>
    </div>`;
  $('.bk-close', el).onclick = leave;

  let pf = null, dead = false, cur = start, fade = 0;
  const flash = () => { const c = $('#bk-count', el); c.classList.add('show'); clearTimeout(fade); fade = setTimeout(() => c.classList.remove('show'), 1800); };
  const setCount = i => { cur = i; $('#bk-count', el).textContent = `${i + 1} / ${N}`; flash(); try { localStorage.setItem(LAST_KEY, String(i)); } catch {} };

  const init = async () => {
    if (dead) return;
    if (!el.isConnected) return requestAnimationFrame(init); // router attaches us after render() returns
    await loadLib();
    if (dead) return;
    const host = $('.bk-book', el);
    const pages = urls.map((u, k) => {
      const d = document.createElement('div');
      d.className = 'page';
      if (k === 0 || k === N - 1) d.dataset.density = 'hard';
      imgs[k].alt = 'Page ' + (k + 1);
      d.append(imgs[k]);
      return d;
    });
    const W = 400;
    pf = new window.St.PageFlip(host, {
      width: W, height: Math.round(W * size.h / size.w),
      size: 'stretch', minWidth: 200, maxWidth: 1200,
      minHeight: 300, maxHeight: 2400,
      showCover: true, mobileScrollSupport: false, usePortrait: true,
      flippingTime: 800, maxShadowOpacity: 0.3, drawShadow: true, startPage: start,
    });
    pf.loadFromHTML(pages);
    pf.on('flip', e => setCount(e.data));
    flash();
  };
  init().catch(e => { el.querySelector('.bk-stage').innerHTML = `<div class="empty"><p class="empty-orn">♡</p><h3>The book is still being bound</h3><p>Try again in a moment.</p></div>`; });

  // Zoom: double-tap, pinch, or the 🔍 button opens the current page in the zoom viewer.
  const stage = $('.bk-stage', el);
  const pageUnder = fx => {
    let k = cur;
    try { if (pf?.getOrientation?.() === 'landscape' && cur > 0 && fx > 0.5) k = Math.min(cur + 1, N - 1); } catch {}
    return k;
  };
  const openZoom = fx => { if (!document.querySelector('.zv')) zoomViewer(urls[pageUnder(fx ?? 0)], `Page ${pageUnder(fx ?? 0) + 1}`); };
  $('.bk-zoom', el).onclick = () => openZoom(0);
  let last = null;
  stage.addEventListener('pointerup', e => {
    const r = stage.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, now = Date.now();
    if (fx < 0.12 || fx > 0.88) { last = null; return; }
    if (last && now - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) { last = null; openZoom(fx); }
    else last = { x: e.clientX, y: e.clientY, t: now };
  });
  stage.addEventListener('touchstart', e => {
    if (e.touches.length < 2) return;
    e.stopPropagation(); e.preventDefault();
    const r = stage.getBoundingClientRect();
    openZoom(((e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left) / r.width);
  }, { capture: true, passive: false });
  const key = e => {
    if (document.querySelector('.zv')) return;
    if (e.key === 'ArrowRight') pf?.flipNext('top'); else if (e.key === 'ArrowLeft') pf?.flipPrev('top'); else if (e.key === 'Escape') leave();
  };
  document.addEventListener('keydown', key);

  return () => { dead = true; clearTimeout(fade); stop(); document.removeEventListener('keydown', key); try { pf?.destroy(); } catch {} pf = null; };
}

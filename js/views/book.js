// The flipbook reader for the private gift book (#/book).
import { esc, $, empty, lightbox } from '../ui.js';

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

const imgSize = src => new Promise(res => {
  const i = new Image();
  i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
  i.onerror = () => res({ w: 3, h: 4 });
  i.src = src;
});

export async function render(el, { db }) {
  const row = await db.get('records', 'book');
  const paths = row?.data?.pages || [];
  if (!paths.length) {
    el.innerHTML = empty('Not on the shelf yet', "The book hasn't been placed on the shelf yet.", '<a class="btn small" href="#/lexicon">Back to the Dictionary</a>');
    return;
  }
  const title = row.data.title || 'The Jo Dictionary';
  const subtitle = row.data.subtitle || 'A 11:11 Publication';
  const urls = await Promise.all(paths.map(p => db.bookUrl(p)));
  const size = await imgSize(urls[0]);
  const N = urls.length;
  let start = parseInt(localStorage.getItem(LAST_KEY) || '0', 10);
  if (!(start >= 0 && start < N)) start = 0;

  el.innerHTML = `
    <div class="bk-wrap">
      <div class="bk-top"><a class="bk-back" href="#/lexicon">‹ Dictionary</a>
        <div class="bk-title"><b>${esc(title)}</b> · <i>${esc(subtitle)}</i></div>
        <button class="bk-zoom" aria-label="Zoom" title="Zoom">🔍</button></div>
      <div class="bk-frame"><div class="bk-stage"><div class="bk-book"></div></div></div>
      <div class="bk-nav">
        <button class="bk-btn" id="bk-prev" aria-label="Previous page">‹</button>
        <span class="bk-count" id="bk-count">Page ${start + 1} of ${N}</span>
        <button class="bk-btn" id="bk-next" aria-label="Next page">›</button>
      </div>
    </div>`;

  let pf = null, dead = false, cur = start;
  const setCount = i => { cur = i; $('#bk-count', el).textContent = `Page ${i + 1} of ${N}`; try { localStorage.setItem(LAST_KEY, String(i)); } catch {} };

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
      d.innerHTML = `<img src="${esc(u)}" alt="Page ${k + 1}" loading="eager" draggable="false">`;
      return d;
    });
    const W = 400;
    pf = new window.St.PageFlip(host, {
      width: W, height: Math.round(W * size.h / size.w),
      size: 'stretch', minWidth: 280, maxWidth: 700,
      minHeight: 360, maxHeight: 1400,
      showCover: true, mobileScrollSupport: false, usePortrait: true,
      flippingTime: 900, maxShadowOpacity: 0.5, drawShadow: true, startPage: start,
    });
    pf.loadFromHTML(pages);
    pf.on('flip', e => setCount(e.data));
    $('#bk-prev', el).onclick = () => pf.flipPrev();
    $('#bk-next', el).onclick = () => pf.flipNext();
  };
  init().catch(e => { el.querySelector('.bk-stage').innerHTML = `<p class="loading">${esc(e.message)}</p>`; });

  const zoom = () => lightbox(urls, cur);
  $('.bk-zoom', el).onclick = zoom;
  // Tap (not drag) on the middle of the book opens the page full-size.
  const stage = $('.bk-stage', el);
  let down = null;
  stage.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; });
  stage.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = Date.now() - down.t;
    const r = stage.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width;
    down = null;
    if (moved < 6 && dt < 300 && fx > 0.2 && fx < 0.8) zoom();
  });
  const key = e => { if (e.key === 'ArrowRight') pf?.flipNext(); else if (e.key === 'ArrowLeft') pf?.flipPrev(); };
  document.addEventListener('keydown', key);

  return () => { dead = true; document.removeEventListener('keydown', key); try { pf?.destroy(); } catch {} pf = null; };
}

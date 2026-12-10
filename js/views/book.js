// The full-screen flipbook reader for the private gift book (#/book).
import { esc, $, lightbox } from '../ui.js';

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

export async function render(el, { db, gift }) {
  document.body.classList.add('book-full'); // hides masthead + tabs; removed in cleanup
  el.classList.remove('view-enter'); // a transform on an ancestor would break position:fixed
  const stop = () => document.body.classList.remove('book-full');
  const leave = () => {
    if (gift?.pending) return gift.finish(); // first close of the birthday gift
    const prev = sessionStorage.getItem('almanac-prev');
    location.hash = prev && prev !== '#/book' ? prev : '#/lexicon';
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
  const size = await imgSize(urls[0]);
  const N = urls.length;
  let start = parseInt(localStorage.getItem(LAST_KEY) || '0', 10);
  if (!(start >= 0 && start < N)) start = 0;

  el.innerHTML = `
    <div class="bk-wrap">
      ${closeBtn}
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
      d.innerHTML = `<img src="${esc(u)}" alt="Page ${k + 1}" loading="eager" draggable="false">`;
      return d;
    });
    const W = 400;
    pf = new window.St.PageFlip(host, {
      width: W, height: Math.round(W * size.h / size.w),
      size: 'stretch', minWidth: 200, maxWidth: 1200,
      minHeight: 300, maxHeight: 2400,
      showCover: true, mobileScrollSupport: false, usePortrait: true,
      flippingTime: 900, maxShadowOpacity: 0.5, drawShadow: true, startPage: start,
    });
    pf.loadFromHTML(pages);
    pf.on('flip', e => setCount(e.data));
    flash();
  };
  init().catch(e => { el.querySelector('.bk-stage').innerHTML = `<p class="loading">${esc(e.message)}</p>`; });

  // Tap (not drag) on the middle of the book opens the page full-size.
  const stage = $('.bk-stage', el);
  let down = null;
  stage.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: Date.now() }; });
  stage.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = Date.now() - down.t;
    const r = stage.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width;
    down = null;
    if (moved < 6 && dt < 300 && fx > 0.2 && fx < 0.8) lightbox(urls, cur);
  });
  const key = e => { if (e.key === 'ArrowRight') pf?.flipNext(); else if (e.key === 'ArrowLeft') pf?.flipPrev(); else if (e.key === 'Escape') leave(); };
  document.addEventListener('keydown', key);

  return () => { dead = true; clearTimeout(fade); stop(); document.removeEventListener('keydown', key); try { pf?.destroy(); } catch {} pf = null; };
}

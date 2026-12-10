// "Us": Moments and Notes behind one tab, with a two-segment switch.
import { $, $$ } from '../ui.js';
import * as moments from './moments.js';
import * as notes from './notes.js';

const KEY = 'almanac-us-seg';
const SEGS = { moments, notes };

export async function render(el, ctx) {
  let seg = localStorage.getItem(KEY) === 'notes' ? 'notes' : 'moments';
  el.innerHTML = `
    <div class="seg" role="tablist">
      <button data-seg="moments">Moments</button><button data-seg="notes">Notes</button>
    </div>
    <div id="us-body"></div>`;
  const body = $('#us-body', el);
  let cleanup = null, token = 0;

  async function mount() {
    const mine = ++token;
    $$('[data-seg]', el).forEach(b => b.classList.toggle('on', b.dataset.seg === seg));
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;
    const child = document.createElement('div');
    body.replaceChildren(child);
    const c = await SEGS[seg].render(child, ctx);
    if (mine !== token) { if (typeof c === 'function') c(); return; }
    cleanup = c;
  }

  el.onclick = e => {
    const b = e.target.closest('[data-seg]');
    if (!b || b.dataset.seg === seg) return;
    seg = b.dataset.seg;
    try { localStorage.setItem(KEY, seg); } catch {}
    mount();
  };
  await mount();
  return () => { token++; if (typeof cleanup === 'function') cleanup(); };
}

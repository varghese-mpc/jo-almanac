// A Tinder-style swipe deck.
//
//   const d = deck(container, items, {
//     front: item => html,            // card face
//     back:  item => html | null,     // optional: tap to flip
//     tone:  item => 'cream' | ...,   // optional card colour class
//     onTap: (item, e, card) => bool, // optional: return true if handled
//     onSwipe: (dir, item) => {},     // 'left' | 'right'
//     stamps: { left: 'NEXT', right: '♥' },
//     end: () => html,                // shown when the deck runs out
//   });
//   d.go(index), d.update(items), d.index

import { esc } from './ui.js';

export function deck(root, items, opts = {}) {
  const o = {
    front: () => '',
    back: null,
    tone: () => '',
    stamps: { left: 'NEXT', right: '♥' },
    end: () => `<div class="deck-end"><p class="empty-orn">❧</p><h3>That's all of them</h3></div>`,
    controls: true,
    ...opts,
  };
  let list = items;
  let i = Math.min(o.start || 0, Math.max(0, list.length));
  let busy = false;

  root.classList.add('deck-wrap');
  root.innerHTML = `
    <div class="deck"></div>
    ${o.controls ? `<div class="deck-controls">
      <button class="dc dc-back" aria-label="Back">↺</button>
      <button class="dc dc-left" aria-label="Next">✕</button>
      <span class="dc-count"></span>
      <button class="dc dc-right" aria-label="Love">♥</button>
    </div>` : ''}`;
  const stage = root.querySelector('.deck');
  const count = root.querySelector('.dc-count');

  // Fit the card stack to what is left of the screen (below the header, above controls + tab bar) so phones never need a page scroll.
  const fit = () => {
    if (!root.isConnected) return;
    const tabs = document.getElementById('tabs');
    const tabsH = tabs && !tabs.hidden ? tabs.offsetHeight : 0;
    const top = stage.getBoundingClientRect().top + window.scrollY;
    const h = window.innerHeight - top - (o.controls ? 88 : 0) - tabsH - 14;
    stage.style.height = Math.round(Math.max(330, Math.min(640, h))) + 'px';
  };
  const fitSoon = () => requestAnimationFrame(() => requestAnimationFrame(fit));
  const onResize = () => { if (!root.isConnected) return window.removeEventListener('resize', onResize); fit(); };
  window.addEventListener('resize', onResize);
  fitSoon(); document.fonts?.ready.then(fitSoon);

  function cardHtml(item, depth) {
    const back = o.back?.(item);
    return `<div class="swipe-card tone-${esc(o.tone(item) || 'cream')} ${back ? 'flippable' : ''}" style="--d:${depth}">
      <div class="sc-inner">
        <div class="sc-face sc-front">${o.front(item)}${back ? '<span class="flip-hint">tap to turn over</span>' : ''}</div>
        ${back ? `<div class="sc-face sc-back">${back}</div>` : ''}
      </div>
      <div class="stamp stamp-right">${esc(o.stamps.right)}</div>
      <div class="stamp stamp-left">${esc(o.stamps.left)}</div>
    </div>`;
  }

  function render() {
    if (i >= list.length) {
      stage.innerHTML = `<div class="swipe-card tone-paper is-end" style="--d:0"><div class="sc-inner"><div class="sc-face">${o.end()}</div></div></div>`;
      stage.querySelector('[data-restart]')?.addEventListener('click', () => { i = 0; render(); });
    } else {
      const visible = list.slice(i, i + 3);
      stage.innerHTML = visible.map((it, k) => cardHtml(it, k)).reverse().join('');
      wire(stage.lastElementChild, list[i]);
      o.onShow?.(list[i], stage.lastElementChild);
    }
    if (count) count.textContent = list.length ? `${Math.min(i + 1, list.length)} / ${list.length}` : '';
    root.querySelector('.dc-back')?.toggleAttribute('disabled', i === 0);
  }

  function fling(dir) {
    if (busy || i >= list.length) return;
    busy = true;
    const card = stage.lastElementChild;
    const item = list[i];
    card.style.transition = 'transform .32s ease-in, opacity .32s';
    const x = (dir === 'right' ? 1 : -1) * (window.innerWidth + 200);
    card.style.transform = `translate(${x}px, 40px) rotate(${dir === 'right' ? 28 : -28}deg)`;
    card.querySelector('.stamp-' + dir).style.opacity = 1;
    if (dir === 'right') burst(root);
    setTimeout(() => { i++; busy = false; render(); o.onSwipe?.(dir, item); }, 300);
  }

  function back() {
    if (busy || i === 0) return;
    i--;
    render();
    const card = stage.lastElementChild;
    card.style.transition = 'none';
    card.style.transform = 'translate(-120%, 20px) rotate(-20deg)';
    requestAnimationFrame(() => requestAnimationFrame(() => { card.style.transition = ''; card.style.transform = ''; }));
  }

  function wire(card, item) {
    let sx = 0, sy = 0, dx = 0, dy = 0, t0 = 0, dragging = false, id = null;
    const right = card.querySelector('.stamp-right'), left = card.querySelector('.stamp-left');
    card.addEventListener('pointerdown', e => {
      if (busy || e.target.closest('button, a, input, textarea, select, [data-nodrag]')) return;
      dragging = true; id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = dy = 0; t0 = performance.now();
      try { card.setPointerCapture(id); } catch {}
      card.style.transition = 'none';
    });
    card.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== id) return;
      dx = e.clientX - sx; dy = e.clientY - sy;
      card.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx / 16}deg)`;
      right.style.opacity = Math.max(0, Math.min(1, dx / 90));
      left.style.opacity = Math.max(0, Math.min(1, -dx / 90));
    });
    const up = e => {
      if (!dragging) return;
      dragging = false;
      const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
      card.style.transition = '';
      if (Math.abs(dx) > 110 || (v > 0.6 && Math.abs(dx) > 40)) return fling(dx > 0 ? 'right' : 'left');
      card.style.transform = '';
      right.style.opacity = left.style.opacity = 0;
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6 && e.type === 'pointerup') {
        if (o.onTap?.(item, e, card)) return;
        if (card.classList.contains('flippable')) card.classList.toggle('flipped');
      }
    };
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', up);
  }

  root.querySelector('.dc-left')?.addEventListener('click', () => fling('left'));
  root.querySelector('.dc-right')?.addEventListener('click', () => fling('right'));
  root.querySelector('.dc-back')?.addEventListener('click', back);
  const onKey = e => {
    if (!root.isConnected) return document.removeEventListener('keydown', onKey);
    if (document.querySelector('#sheet-root.open, .lightbox')) return;
    if (e.key === 'ArrowRight') fling('right');
    if (e.key === 'ArrowLeft') fling('left');
    if (e.key === 'Backspace' || e.key === 'ArrowUp') back();
  };
  document.addEventListener('keydown', onKey);

  render();
  return {
    get index() { return i; },
    go(n) { i = Math.max(0, Math.min(n, list.length)); render(); },
    update(next, keepIndex = true) { list = next; if (!keepIndex) i = 0; i = Math.min(i, list.length); render(); },
    next: () => fling('left'),
    destroy() { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); },
  };
}

// Little hearts that float up when something is loved.
export function burst(root) {
  const host = document.createElement('div');
  host.className = 'burst';
  host.innerHTML = Array.from({ length: 16 }, (_, k) =>
    `<span style="--x:${(Math.random() - 0.5) * 260}px;--r:${(Math.random() - 0.5) * 60}deg;--s:${0.7 + Math.random() * 0.9};--t:${k * 70}ms">♥</span>`).join('');
  root.append(host);
  setTimeout(() => host.remove(), 2600);
}

export function confetti() {
  const host = document.createElement('div');
  host.className = 'confetti';
  const colors = ['#f6c915', '#ffe066', '#ffb81f', '#fff6c2', '#ff8fa8', '#ffffff'];
  host.innerHTML = Array.from({ length: 90 }, () =>
    `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};--d:${3.2 + Math.random() * 2.8}s;--delay:${Math.random() * 0.9}s;--r:${Math.random() * 720}deg"></i>`).join('');
  document.body.append(host);
  setTimeout(() => host.remove(), 7200);
}

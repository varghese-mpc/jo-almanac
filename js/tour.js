// First-run coach-mark tour: spotlight ring + tooltip bubble over the tab bar.
import { confetti } from './deck.js';

export const TOUR_KEY = 'almanac-tour-done';
export const tourDone = () => { try { return localStorage.getItem(TOUR_KEY) === '1'; } catch { return true; } };

const STEPS = [
  { t: 'Welcome to your almanac, Jo 💛', p: 'A little tour of everything in here. 30 seconds, promise.' },
  { sel: '[data-tab="today"]', t: 'Today', p: 'Your daily deck: forecast, our day count, little surprises. Swipe like you mean it.' },
  { sel: '[data-tab="lexicon"]', t: 'The Jo Dictionary', p: "Every name I've ever called you, and what it meant. Your book lives here too." },
  { sel: '[data-tab="permissions"]', t: 'Permission Booklet', p: 'Submit your requests. I grant (mostly). Puppy eyes help.' },
  { sel: '[data-tab="us"]', t: 'Moments & Notes', p: 'Snap our day, and leave sticky notes for each other.' },
  { sel: '[data-tab="find"]', t: 'Find new guys', p: 'Unsatisfied with the current one? Browse other options near you 😌' },
  { sel: '[data-tab="treasure"]', t: 'Treasure', p: "Gifts hide here. Some unlock on dates, some you'll only find if you look on the right day." },
  { t: "That's it. Happy birthday, Jo ♥", p: 'Everything is yours. Go wander.', last: true },
];

let active = null;

export function startTour({ onDone, preview = false } = {}) {
  if (active) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('div');
  root.className = 'tour' + (reduce ? ' tour-still' : '');
  root.innerHTML = `<div class="tour-hit"></div><div class="tour-ring"></div>
    <div class="tour-bubble" role="dialog" aria-live="polite"><i class="tour-arrow"></i>
      <h3></h3><p></p>
      <div class="tour-foot"><span class="tour-dots"></span><span class="tour-btns"><button class="tour-skip" type="button">Skip</button><button class="tour-next" type="button">Next</button></span></div>
    </div>`;
  document.body.append(root);
  const $q = s => root.querySelector(s);
  const ring = $q('.tour-ring'), bub = $q('.tour-bubble'), arrow = $q('.tour-arrow');
  let i = 0, finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (!preview) { try { localStorage.setItem(TOUR_KEY, '1'); } catch {} }
    window.removeEventListener('resize', place);
    root.classList.add('out');
    setTimeout(() => root.remove(), reduce ? 0 : 250);
    active = null;
    onDone?.();
  };
  const next = () => {
    if (STEPS[i].last) { confetti(); return finish(); }
    i++; show();
  };

  function place() {
    const s = STEPS[i], vw = innerWidth, vh = innerHeight;
    const el = s.sel && document.querySelector(s.sel);
    let r = el && el.getBoundingClientRect();
    if (r && !(r.width && r.height)) r = null;
    const pad = 4;
    if (r) {
      ring.classList.remove('nt');
      ring.style.width = r.width + pad * 2 + 'px'; ring.style.height = r.height + pad * 2 + 'px';
      ring.style.transform = `translate(${r.left - pad}px,${r.top - pad}px)`;
    } else {
      ring.classList.add('nt');
      ring.style.width = '0px'; ring.style.height = '0px';
      ring.style.transform = `translate(${vw / 2}px,${vh / 2}px)`;
    }
    const sat = parseFloat(getComputedStyle(root).getPropertyValue('--sat')) || 0;
    const bw = Math.min(320, vw - 24);
    bub.style.width = bw + 'px';
    const bh = bub.offsetHeight, gap = 16, m = 12;
    let left, top, up = false;
    if (r) {
      left = Math.min(Math.max(m, r.left + r.width / 2 - bw / 2), vw - bw - m);
      const below = r.bottom + pad + gap;
      if (below + bh <= vh - m) top = below; else { top = r.top - pad - gap - bh; up = true; }
      top = Math.max(m + sat, top);
      const ax = Math.min(Math.max(18, r.left + r.width / 2 - left), bw - 18);
      arrow.style.left = ax + 'px';
      arrow.className = 'tour-arrow ' + (up ? 'dn' : 'up');
    } else {
      left = (vw - bw) / 2; top = Math.max(m, (vh - bh) / 2);
      arrow.className = 'tour-arrow none';
    }
    bub.style.transform = `translate(${left}px,${top}px)`;
  }

  function show() {
    const s = STEPS[i];
    bub.classList.add('swap');
    const apply = () => {
      $q('h3').textContent = s.t; $q('p').textContent = s.p;
      $q('.tour-next').textContent = s.last ? "Let's go" : 'Next';
      $q('.tour-skip').hidden = !!s.last;
      $q('.tour-dots').textContent = `${i + 1} / ${STEPS.length}`;
      place();
      bub.classList.remove('swap');
    };
    reduce ? apply() : setTimeout(apply, i ? 120 : 0);
  }

  $q('.tour-next').onclick = e => { e.stopPropagation(); next(); };
  $q('.tour-skip').onclick = e => { e.stopPropagation(); finish(); };
  $q('.tour-hit').onclick = next;
  window.addEventListener('resize', place);
  active = { finish };
  show();
  requestAnimationFrame(() => root.classList.add('in'));
}

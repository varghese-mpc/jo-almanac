// Small UI helpers shared by every view.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Dates like '2024-03-09' are treated as calendar days (no timezone shift).
export function parseDay(s) {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const longDate = d => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const fullDate = d => `${DAYS[d.getDay()]}, ${longDate(d)}`;
export const shortDay = d => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
export const monthYear = d => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const dayName = d => DAYS[d.getDay()];

export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = new Date(iso);
  if (s < 86400 * 6) return `${DAYS[d.getDay()]}, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  return `${shortDay(d)} ${d.getFullYear()}`;
}

export const daysBetween = (a, b) => Math.round((parseDay(b.toISOString ? isoDay(b) : b) - parseDay(isoDay(a))) / 86400000);
export function isoDay(d) {
  if (typeof d === 'string') return d.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Raw technical errors (network, database) become something kind.
const TECHY = /failed to fetch|network|jwt|violates|row-level|typeerror|pgrst|load failed|sql|unexpected token/i;
export function toast(msg) {
  const t = $('#toast');
  msg = String(msg ?? '');
  if (!msg || TECHY.test(msg)) msg = 'That did not go through. Check your connection and try again ♥';
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2600);
}

// Bottom sheet with a form. `fields` render as HTML; resolves with FormData or null.
export function sheet(title, innerHtml, { submit = 'Save', onOpen } = {}) {
  return new Promise(resolve => {
    const root = $('#sheet-root');
    root.innerHTML = `
      <div class="sheet-backdrop"></div>
      <form class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-grip"></div>
        <h2 class="sheet-title">${esc(title)}</h2>
        ${innerHtml}
        <div class="sheet-actions">
          <button type="button" class="btn ghost" data-cancel>Cancel</button>
          <button type="submit" class="btn">${esc(submit)}</button>
        </div>
      </form>`;
    const form = $('.sheet', root);
    requestAnimationFrame(() => root.classList.add('open'));
    const close = val => {
      document.removeEventListener('keydown', onEsc);
      root.classList.remove('open');
      setTimeout(() => (root.innerHTML = ''), 250);
      resolve(val);
    };
    $('.sheet-backdrop', root).onclick = () => close(null);
    $('[data-cancel]', form).onclick = () => close(null);
    form.onsubmit = e => {
      e.preventDefault();
      const btn = $('[type=submit]', form);
      btn.disabled = true;
      btn.textContent = 'Saving…';
      close(new FormData(form));
    };
    form.addEventListener('focusin', e => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320);
    });
    const onEsc = e => { if (e.key === 'Escape') { document.removeEventListener('keydown', onEsc); close(null); } };
    document.addEventListener('keydown', onEsc);
    onOpen?.(form);
    setTimeout(() => $('input, textarea', form)?.focus(), 260);
  });
}

// Photo input preview helper used in sheets.
export function wirePhotoPreview(form, multiple = false) {
  const input = $('input[type=file]', form);
  const prev = $('.photo-preview', form);
  if (!input || !prev) return;
  input.onchange = () => {
    prev.innerHTML = '';
    [...input.files].slice(0, multiple ? 12 : 1).forEach(f => {
      const img = document.createElement('img');
      img.src = URL.createObjectURL(f);
      prev.append(img);
    });
  };
}

export function lightbox(urls, start = 0) {
  let i = start;
  const root = document.createElement('div');
  root.className = 'lightbox';
  const render = () => {
    root.innerHTML = `
      <img src="${esc(urls[i])}" alt="">
      ${urls.length > 1 ? `<button class="lb-prev" aria-label="Previous">‹</button><button class="lb-next" aria-label="Next">›</button><p class="lb-count">${i + 1} / ${urls.length}</p>` : ''}
      <button class="lb-close" aria-label="Close">×</button>`;
    $('.lb-close', root).onclick = () => root.remove();
    if (urls.length > 1) {
      $('.lb-prev', root).onclick = e => { e.stopPropagation(); i = (i - 1 + urls.length) % urls.length; render(); };
      $('.lb-next', root).onclick = e => { e.stopPropagation(); i = (i + 1) % urls.length; render(); };
    }
  };
  root.onclick = e => { if (e.target === root) root.remove(); };
  render();
  document.body.append(root);
}

export const empty = (title, line, cta = '') => `
  <div class="empty">
    <p class="empty-orn">❧</p>
    <h3>${esc(title)}</h3>
    <p>${esc(line)}</p>
    ${cta}
  </div>`;

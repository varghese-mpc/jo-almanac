import { esc, $, $$, sheet, toast, parseDay, longDate, lightbox, wirePhotoPreview } from '../ui.js';
import { deck } from '../deck.js';

const TONES = ['gold', 'blush', 'sky', 'cream', 'sage', 'wine', 'ink'];

const form = (f = {}) => `
  <label class="f">What was the first?<input type="text" name="title" required placeholder="First trip to the hills" value="${esc(f.title)}"></label>
  <label class="f">When<input type="date" name="date" required value="${esc(f.date || '')}"></label>
  <label class="f">The story<textarea name="story" placeholder="A line or two you'll want to read in ten years.">${esc(f.story)}</textarea></label>
  <label class="file-btn">📷 ${f.id ? 'Add more photos' : 'Add photos'}<input type="file" name="photos" accept="image/*" multiple></label>
  <div class="photo-preview"></div>`;

let mode = 'deck';
let pos = 0;

export async function render(el, ctx) {
  const { db } = ctx;
  const firsts = await db.list('firsts', { order: 'date', asc: true });
  const urls = {};
  await Promise.all(firsts.flatMap(f => (f.photos || []).map(async p => (urls[p] = await db.photoUrl(p)))));
  const allPhotos = firsts.flatMap(f => (f.photos || []).map(p => ({ f, p })));
  const years = [...new Set(firsts.map(f => f.date.slice(0, 4)))];

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">The Calendar of</p><h2>Firsts</h2></div>
      <div style="display:flex;gap:8px">
        ${allPhotos.length ? `<button class="btn small ghost" id="mode">${mode === 'deck' ? 'Photo wall' : 'Cards'}</button>` : ''}
        <button class="btn small" id="add">+</button>
      </div>
    </div>
    ${mode === 'deck' && years.length > 1 ? `<div class="pills">${years.map(y => `<button class="pill" data-year="${y}">${y}</button>`).join('')}</div>` : ''}
    <div id="d"></div>`;

  if (mode === 'wall') {
    $('#d', el).innerHTML = `<div class="wall">${allPhotos.map(({ f, p }, i) => `
      <figure data-wall="${i}"><img loading="lazy" src="${esc(urls[p])}" alt=""><figcaption>${esc(f.title)} · ${esc(f.date.slice(0, 4))}</figcaption></figure>`).join('')}</div>`;
    $$('[data-wall]', el).forEach(fig => (fig.onclick = () => lightbox(allPhotos.map(x => urls[x.p]), Number(fig.dataset.wall))));
  } else {
    const photoIdx = new Map();
    const d = deck($('#d', el), firsts, {
      start: pos,
      tone: f => (f.photos?.length ? 'photo' : TONES[firsts.indexOf(f) % TONES.length]),
      stamps: { left: 'NEXT', right: '♥' },
      front: f => {
        const ps = f.photos || [];
        const date = `<span class="ph-date">${esc(longDate(parseDay(f.date)))}</span>`;
        const edit = `<button class="card-edit" data-edit="${esc(f.id)}" aria-label="Edit">✎</button>`;
        if (!ps.length) return `${edit}
          <p class="card-eyebrow">${esc(longDate(parseDay(f.date)))}</p>
          <div class="card-center"><div class="card-title">${esc(f.title)}</div>
          ${f.story ? `<p class="card-body" style="margin-top:16px;font-size:18px">${esc(f.story)}</p>` : ''}</div>
          <p class="card-foot">No. ${firsts.indexOf(f) + 1} of ${firsts.length}</p>`;
        return `${edit}
          <div class="ph-wrap">${ps.map((p, k) => `<img src="${esc(urls[p])}" class="${k === 0 ? 'on' : ''}" alt="" draggable="false">`).join('')}</div>
          ${ps.length > 1 ? `<div class="ph-bars">${ps.map((_, k) => `<i class="${k === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}
          <div class="ph-shade"></div>
          <div class="ph-text">${date}<div class="card-title" style="margin-top:6px">${esc(f.title)}</div>${f.story ? `<p>${esc(f.story)}</p>` : ''}</div>`;
      },
      // Tinder-style: tap the left/right side of a photo card to flip through photos.
      onTap: (f, e, card) => {
        const ps = f.photos || [];
        if (!ps.length) return false;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        let k = photoIdx.get(f.id) || 0;
        if (x < 0.33) k = Math.max(0, k - 1);
        else if (x > 0.67) k = Math.min(ps.length - 1, k + 1);
        else { lightbox(ps.map(p => urls[p]), k); return true; }
        photoIdx.set(f.id, k);
        card.querySelectorAll('.ph-wrap img').forEach((im, j) => im.classList.toggle('on', j === k));
        card.querySelectorAll('.ph-bars i').forEach((b, j) => b.classList.toggle('on', j <= k));
        return true;
      },
      onSwipe: () => { pos = d.index; },
      end: () => `<div class="deck-end"><p class="empty-orn">✦</p><h3>${firsts.length ? 'And then… today.' : 'The first page is blank'}</h3>
        <p>${firsts.length ? 'More firsts are on their way.' : 'Add the day you met, then keep going.'}</p>${firsts.length ? '<button class="btn small" data-restart>From the beginning</button>' : ''}</div>`,
    });
    $$('[data-year]', el).forEach(b => (b.onclick = () => { pos = firsts.findIndex(f => f.date.startsWith(b.dataset.year)); d.go(pos); }));
  }

  const edit = async f => {
    const fd = await sheet(f ? 'Edit this first' : 'A new first', form(f || {}) + (f ? `<p style="margin-top:14px"><button type="button" class="btn small ghost" id="del">Delete</button></p>` : ''), {
      onOpen: form => {
        wirePhotoPreview(form, true);
        const del = $('#del', form);
        if (del) del.onclick = async () => {
          if (!confirm(`Delete “${f.title}” and its photos?`)) return;
          await Promise.all((f.photos || []).map(p => db.removePhoto(p)));
          await db.remove('firsts', f.id);
          $('[data-cancel]', form).click();
          render(el, ctx);
        };
      },
    });
    if (!fd) return;
    try {
      const files = fd.getAll('photos').filter(x => x && x.size);
      if (files.length) toast(`Uploading ${files.length} photo${files.length > 1 ? 's' : ''}…`);
      const paths = [];
      for (const file of files) paths.push(await db.uploadPhoto(file));
      const row = { title: fd.get('title'), date: fd.get('date'), story: fd.get('story') };
      if (f) await db.update('firsts', f.id, { ...row, photos: [...(f.photos || []), ...paths] });
      else await db.insert('firsts', { ...row, photos: paths });
      toast('Added to the calendar');
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };

  el.onclick = e => {
    const b = e.target.closest('[data-edit]');
    if (b) edit(firsts.find(f => f.id === b.dataset.edit));
  };
  $('#add', el).onclick = () => edit(null);
  const m = $('#mode', el);
  if (m) m.onclick = () => { mode = mode === 'deck' ? 'wall' : 'deck'; render(el, ctx); };
}

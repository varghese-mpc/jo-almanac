import { esc, $, $$, sheet, toast, parseDay, shortDay, longDate, lightbox, wirePhotoPreview, empty } from '../ui.js';

const form = (f = {}) => `
  <label class="f">What was the first?<input type="text" name="title" required placeholder="First trip to the hills" value="${esc(f.title)}"></label>
  <label class="f">When<input type="date" name="date" required value="${esc(f.date || '')}"></label>
  <label class="f">The story<textarea name="story" placeholder="A line or two you'll want to read in ten years.">${esc(f.story)}</textarea></label>
  <label class="f">Photos</label>
  <label class="file-btn">📷 ${f.id ? 'Add more photos' : 'Choose photos'}<input type="file" name="photos" accept="image/*" multiple></label>
  <div class="photo-preview"></div>`;

let mode = 'timeline';

export async function render(el, ctx) {
  const { db } = ctx;
  const firsts = await db.list('firsts', { order: 'date', asc: true });
  const urls = {};
  await Promise.all(firsts.flatMap(f => (f.photos || []).map(async p => (urls[p] = await db.photoUrl(p)))));

  const gallery = f => {
    const ps = f.photos || [];
    if (!ps.length) return '';
    const shown = ps.slice(0, 6);
    return `<div class="gallery n${Math.min(shown.length, 3)}">${shown.map((p, i) => `
      <button data-lb="${esc(f.id)}" data-i="${i}"><img loading="lazy" src="${esc(urls[p])}" alt=""></button>`).join('')}</div>
      ${ps.length > 6 ? `<p style="font-size:13px;color:var(--ink-3);margin-top:6px">+${ps.length - 6} more</p>` : ''}`;
  };

  let lastYear = null;
  const timeline = firsts.map(f => {
    const y = f.date.slice(0, 4);
    const yh = y !== lastYear ? `<div class="tl-year">${y}</div>` : '';
    lastYear = y;
    return `${yh}<article class="tl-item">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="tl-date">${esc(shortDay(parseDay(f.date)))}</span>
        <button class="icon-btn" data-edit="${esc(f.id)}" aria-label="Edit">✎</button>
      </div>
      <h3>${esc(f.title)}</h3>
      ${f.story ? `<p>${esc(f.story)}</p>` : ''}
      ${gallery(f)}
    </article>`;
  }).join('');

  const allPhotos = firsts.flatMap(f => (f.photos || []).map(p => ({ f, p })));
  const wall = allPhotos.map(({ f, p }, i) => `
    <figure data-wall="${i}"><img loading="lazy" src="${esc(urls[p])}" alt=""><figcaption>${esc(f.title)} · ${esc(f.date.slice(0, 4))}</figcaption></figure>`).join('');

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">Part II</p><h2>The Calendar of Firsts</h2><p>${firsts.length ? `${firsts.length} firsts, ${allPhotos.length} photographs.` : 'Where it all started, and everything after.'}</p></div>
      <button class="btn small" id="add">+ First</button>
    </div>
    ${allPhotos.length ? `<div style="margin-bottom:16px"><div class="view-toggle"><button data-mode="timeline" class="${mode === 'timeline' ? 'on' : ''}">Timeline</button><button data-mode="wall" class="${mode === 'wall' ? 'on' : ''}">Photo wall</button></div></div>` : ''}
    ${!firsts.length ? empty('The first page is blank', 'Add the day you met, then keep going.') :
      mode === 'wall' && allPhotos.length ? `<div class="wall">${wall}</div>` : `<div class="timeline">${timeline}</div>`}
  `;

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
          toast('Removed');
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

  $('#add', el).onclick = () => edit(null);
  $$('[data-edit]', el).forEach(b => (b.onclick = () => edit(firsts.find(f => f.id === b.dataset.edit))));
  $$('[data-mode]', el).forEach(b => (b.onclick = () => { mode = b.dataset.mode; render(el, ctx); }));
  $$('[data-lb]', el).forEach(b => (b.onclick = () => {
    const f = firsts.find(x => x.id === b.dataset.lb);
    lightbox(f.photos.map(p => urls[p]), Number(b.dataset.i));
  }));
  $$('[data-wall]', el).forEach(fig => (fig.onclick = () => lightbox(allPhotos.map(x => urls[x.p]), Number(fig.dataset.wall))));
}

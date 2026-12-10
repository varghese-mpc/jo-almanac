import { esc, $, $$, sheet, toast, timeAgo, fullDate, isoDay, lightbox, wirePhotoPreview, empty } from '../ui.js';

const composeForm = capture => `
  <label class="file-btn">📷 ${capture ? 'Take a photo' : 'Pick a photo'} (optional)
    <input type="file" name="photo" accept="image/*" ${capture ? 'capture="environment"' : ''}>
  </label>
  <div class="photo-preview"></div>
  <label class="f">A note<textarea name="note" placeholder="What's happening right now?"></textarea></label>`;

export async function render(el, ctx) {
  const { db, me, seenKey, refreshBadges } = ctx;
  const lastSeen = localStorage.getItem(seenKey('moments')) || '1970';
  const list = await db.list('moments');
  const urls = {};
  await Promise.all(list.filter(m => m.photo).map(async m => (urls[m.id] = await db.photoUrl(m.photo))));

  let lastDay = null;
  const feed = list.map(m => {
    const d = new Date(m.created_at);
    const day = isoDay(d);
    const divider = day !== lastDay ? `<div class="day-divider">${day === isoDay(new Date()) ? 'Today' : esc(fullDate(d))}</div>` : '';
    lastDay = day;
    const mine = m.author === me.email;
    const name = db.nameOf(m.author);
    const isNew = !mine && m.created_at > lastSeen;
    return `${divider}
      <article class="moment ${m.photo ? '' : 'moment-noimg'} ${isNew ? 'new' : ''}">
        ${m.photo ? `<img src="${esc(urls[m.id])}" alt="" data-photo="${esc(m.id)}" loading="lazy">` : ''}
        <div class="moment-body">
          <div class="moment-who">
            <span class="avatar ${name === 'Varghese' ? 'b' : ''}">${esc(name[0])}</span>
            <span><b>${esc(name)}</b> · ${esc(timeAgo(m.created_at))}${isNew ? ' · <span style="color:var(--accent);font-weight:600">new</span>' : ''}</span>
            ${mine ? `<button class="icon-btn" style="margin-left:auto" data-del="${esc(m.id)}" aria-label="Delete">🗑</button>` : ''}
          </div>
          ${m.note ? `<p class="moment-note">${esc(m.note)}</p>` : ''}
        </div>
      </article>`;
  }).join('');

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">Part III</p><h2>Moments</h2><p>Little snaps from wherever you are.</p></div>
    </div>
    <div class="compose">
      <button class="btn accent" id="snap">📷 Snap</button>
      <button class="btn ghost" id="write">✎ Note / gallery</button>
    </div>
    ${list.length ? feed : empty('Nothing shared yet', 'Send the first moment of the day.')}
  `;

  const compose = async capture => {
    const fd = await sheet('Share a moment', composeForm(capture), { submit: 'Share', onOpen: f => wirePhotoPreview(f) });
    if (!fd) return;
    const file = fd.get('photo');
    const note = (fd.get('note') || '').trim();
    if (!note && !(file && file.size)) return toast('Add a photo or a note');
    try {
      toast('Sending…');
      const photo = file && file.size ? await db.uploadPhoto(file) : null;
      await db.insert('moments', { note, photo });
      toast('Shared ♥');
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };
  $('#snap', el).onclick = () => compose(true);
  $('#write', el).onclick = () => compose(false);

  $$('[data-photo]', el).forEach(img => (img.onclick = () => lightbox([img.src])));
  $$('[data-del]', el).forEach(b => (b.onclick = async () => {
    if (!confirm('Delete this moment?')) return;
    const m = list.find(x => x.id === b.dataset.del);
    await db.removePhoto(m.photo);
    await db.remove('moments', m.id);
    render(el, ctx);
  }));

  // Seen everything up to now.
  localStorage.setItem(seenKey('moments'), new Date().toISOString());
  refreshBadges();

  // Live updates while this page is open.
  let t;
  const stop = db.subscribe('moments', () => { clearTimeout(t); t = setTimeout(() => el.isConnected && render(el, ctx), 400); });
  return stop;
}

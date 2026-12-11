import { esc, $, $$, toast, timeAgo, isoDay, lightbox } from '../ui.js';
import { deck, burst } from '../deck.js';
import { openCamera, reactionBar } from '../camera.js';

const TEXT_TONES = ['wine', 'sky', 'gold', 'sage', 'blush', 'ink'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

let mode = 'deck';
let dayFilter = null;
let month = null; // 'YYYY-MM' shown in the calendar

const DONE_KEY = 'moments-done';
const readDone = () => { try { return JSON.parse(localStorage.getItem(DONE_KEY)) || {}; } catch { return {}; } };

async function savePhoto(url, created) {
  try {
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], `moment-${isoDay(new Date(created))}.jpg`, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); toast('Saved 💛'); } catch (e) { if (e.name !== 'AbortError') throw e; }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Saved 💛');
  } catch { toast('Could not save that photo. Try again ♥'); }
}

// Days in a row (ending today or yesterday) on which you both shared something.
function streak(list, people) {
  const byDay = {};
  list.forEach(m => { (byDay[isoDay(new Date(m.created_at))] ||= new Set()).add(m.author); });
  const both = d => byDay[d] && people.every(p => byDay[d].has(p));
  const d = new Date();
  if (!both(isoDay(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (both(isoDay(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export async function render(el, ctx) {
  const { db, me, seenKey, refreshBadges } = ctx;
  const lastSeen = localStorage.getItem(seenKey('moments')) || '1970';
  const list = await db.list('moments');
  const urls = {};
  await Promise.all(list.filter(m => m.photo).map(async m => (urls[m.id] = await db.photoUrl(m.photo))));
  const people = [...new Set(list.map(m => m.author))];
  const st = people.length >= 2 ? streak(list, people) : 0;
  const shown = dayFilter ? list.filter(m => isoDay(new Date(m.created_at)) === dayFilter) : list;

  // Already swiped through everything today (and nothing newer since)? Keep the end card.
  const done = readDone();
  const newest = shown[0]?.created_at || '';
  const finished = !dayFilter && shown.length && done.day === isoDay(new Date()) && done.latest >= newest;

  el.innerHTML = `
    <div class="sec-head">
      <div><h2>Moments${st ? ` <small class="streak" title="${st} ${st === 1 ? 'day' : 'days'} in a row">🔥 ${st}</small>` : ''}</h2></div>
      <div class="sec-actions">
        <button class="btn small ghost" id="mode">${mode === 'deck' ? '🗓' : 'Cards'}</button>
        <button class="snap-btn" id="snap" aria-label="Open camera"><span></span></button>
      </div>
    </div>
    ${dayFilter && mode === 'deck' ? `<div class="pills"><button class="pill on" id="clear">${esc(new Date(dayFilter + 'T00:00').toDateString())} ✕</button></div>` : ''}
    <div id="d"></div>`;

  if (mode === 'calendar') {
    const latest = list[0] ? isoDay(new Date(list[0].created_at)).slice(0, 7) : isoDay(new Date()).slice(0, 7);
    month ||= latest;
    const [y, mo] = month.split('-').map(Number);
    const first = new Date(y, mo - 1, 1);
    const daysIn = new Date(y, mo, 0).getDate();
    const byDay = {};
    list.forEach(m => { const k = isoDay(new Date(m.created_at)); (byDay[k] ||= []).push(m); });
    const cells = [];
    for (let k = 0; k < first.getDay(); k++) cells.push('<div></div>');
    for (let dd = 1; dd <= daysIn; dd++) {
      const key = `${month}-${String(dd).padStart(2, '0')}`;
      const ms = byDay[key] || [];
      const pic = ms.find(m => m.photo);
      cells.push(`<button class="cal-day ${ms.length ? 'has' : ''}" ${ms.length ? `data-day="${key}"` : 'disabled'} style="${pic ? `background-image:url('${esc(urls[pic.id])}')` : ''}">
        <span>${dd}</span>${ms.length > 1 ? `<i>${ms.length}</i>` : ''}</button>`);
    }
    const shift = n => { const d = new Date(y, mo - 1 + n, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; render(el, ctx); };
    $('#d', el).innerHTML = `
      <div class="cal-head"><button class="icon-btn" id="prev">‹</button><h3>${MONTHS[mo - 1]} ${y}</h3><button class="icon-btn" id="next">›</button></div>
      <div class="cal-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(w => `<b>${w}</b>`).join('')}${cells.join('')}</div>`;
    $('#prev', el).onclick = () => shift(-1);
    $('#next', el).onclick = () => shift(1);
    $$('[data-day]', el).forEach(b => (b.onclick = () => { dayFilter = b.dataset.day; mode = 'deck'; render(el, ctx); }));
  } else {
    deck($('#d', el), shown, {
      start: finished ? shown.length : 0,
      onSwipe: (dir, m) => { if (!dayFilter && m === shown[shown.length - 1]) localStorage.setItem(DONE_KEY, JSON.stringify({ day: isoDay(new Date()), latest: newest })); },
      tone: m => (m.photo ? 'photo' : TEXT_TONES[list.indexOf(m) % TEXT_TONES.length]),
      stamps: { left: 'NEXT', right: '♥' },
      front: m => {
        const name = db.nameOf(m.author);
        const mine = m.author === me.email;
        const isNew = !mine && m.created_at > lastSeen;
        const theirs = Object.entries(m.reactions || {}).filter(([k]) => k !== me.email).map(([, v]) => v).join(' ');
        const head = `<div class="m-head"><span class="avatar ${name === 'Varghese' ? 'b' : ''}">${esc(name[0])}</span>
          <span><b>${esc(mine ? 'You' : name)}</b> · ${esc(timeAgo(m.created_at))}</span>${isNew ? '<span class="m-new">new</span>' : ''}
          ${mine ? `<button class="m-del" data-del="${esc(m.id)}" aria-label="Delete">🗑</button>` : ''}</div>`;
        const reacts = mine ? (theirs ? `<div class="m-got">${esc(db.nameOf(Object.keys(m.reactions).find(k => k !== me.email)))} reacted ${esc(theirs)}</div>` : '')
          : reactionBar(m, me.email);
        if (m.photo) return `<div class="ph-wrap"><img class="on" src="${esc(urls[m.id])}" alt="" draggable="false"></div>
          <div class="ph-shade"></div>${head}
          <button class="m-dl" data-dl="${esc(m.id)}" aria-label="Download photo">↓</button>
          ${m.note ? `<div class="m-caption">${esc(m.note)}</div>` : ''}
          <div class="m-foot">${reacts}</div>`;
        return `${head}<div class="card-center"><p class="card-lede" style="font-size:clamp(26px,7.5vw,38px)">${esc(m.note)}</p></div><div class="m-foot">${reacts}</div>`;
      },
      onTap: (m, e) => { if (m.photo) { lightbox([urls[m.id]]); return true; } },
      end: () => `<div class="deck-end"><p class="empty-orn">◉</p><h3>${shown.length ? "You're all caught up 💛" : 'Nothing shared yet'}</h3>
        <p>${shown.length ? 'New moments will appear here' : 'Open the camera and send the first moment.'}</p>
        <button class="btn small accent" data-snap>📸 Open camera</button>${shown.length ? ' <button class="btn small ghost" data-restart>↺ Rewind today</button>' : ''}</div>`,
    });
  }

  const snap = async () => {
    const res = await openCamera();
    if (!res) return;
    try {
      toast('Sending…');
      const photo = res.blob ? await db.uploadPhoto(res.blob) : null;
      await db.insert('moments', { note: res.note || null, photo, reactions: {} });
      toast('Sent ♥');
      dayFilter = null;
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };

  el.onclick = async e => {
    if (e.target.closest('#snap, [data-snap]')) return snap();
    if (e.target.closest('#mode')) { mode = mode === 'deck' ? 'calendar' : 'deck'; return render(el, ctx); }
    if (e.target.closest('#clear')) { dayFilter = null; return render(el, ctx); }
    if (e.target.closest('[data-restart]')) { localStorage.removeItem(DONE_KEY); return; }
    const dl = e.target.closest('[data-dl]');
    if (dl) { e.stopPropagation(); const m = list.find(x => x.id === dl.dataset.dl); return savePhoto(urls[m.id], m.created_at); }
    const r = e.target.closest('[data-react]');
    if (r) {
      const m = list.find(x => x.id === r.dataset.react);
      const reactions = { ...(m.reactions || {}) };
      reactions[me.email] = reactions[me.email] === r.dataset.emoji ? undefined : r.dataset.emoji;
      if (!reactions[me.email]) delete reactions[me.email];
      m.reactions = reactions;
      r.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === r && !!reactions[me.email]));
      if (reactions[me.email]) burst(r.closest('.deck-wrap') || el);
      await db.update('moments', m.id, { reactions });
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del && confirm('Delete this moment?')) {
      const m = list.find(x => x.id === del.dataset.del);
      await db.removePhoto(m.photo);
      await db.remove('moments', m.id);
      render(el, ctx);
    }
  };

  localStorage.setItem(seenKey('moments'), new Date().toISOString());
  refreshBadges();

  let t;
  return db.subscribe('moments', () => { clearTimeout(t); t = setTimeout(() => el.isConnected && !document.querySelector('.cam') && render(el, ctx), 600); });
}

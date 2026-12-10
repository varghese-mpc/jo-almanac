import { esc, $, sheet, toast, parseDay, longDate } from '../ui.js';
import { deck } from '../deck.js';

const TONES = ['cream', 'blush', 'ink', 'sky', 'gold', 'sage', 'wine'];

const form = (n = {}) => `
  <label class="f">Name<input type="text" name="name" required value="${esc(n.name)}"></label>
  <label class="f">How it's said<input type="text" name="pronounce" placeholder="e.g. muth-u-mani" value="${esc(n.pronounce)}"></label>
  <label class="f">First used<input type="date" name="first_used" value="${esc(n.first_used || '')}"></label>
  <label class="f">What it means<textarea name="meaning">${esc(n.meaning)}</textarea></label>
  <label class="f">Origin<textarea name="origin" placeholder="Where did it come from?">${esc(n.origin)}</textarea></label>
  <label class="f">Used in a sentence<input type="text" name="example" value="${esc(n.example)}"></label>
  <label class="f">Status
    <select name="status">${['in use', 'rare', 'retired', 'future'].map(s => `<option ${n.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
  </label>`;

const toRow = fd => { const r = Object.fromEntries(fd); r.first_used ||= null; return r; };

let pos = 0; // remember where she was in the deck

export async function render(el, ctx) {
  const { db } = ctx;
  const names = await db.list('names', { order: 'created_at', asc: true });
  const tone = n => TONES[names.indexOf(n) % TONES.length];

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">Every name, so far</p><h2>The Jo Dictionary</h2></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${ctx.gift?.pending ? '' : '<a class="btn small ghost" href="#/book" style="text-decoration:none">📖 Read the book</a>'}<button class="btn small ghost" id="all">All ${names.length}</button><button class="btn small" id="add">+</button></div>
    </div>
    <div id="d"></div>`;

  const d = deck($('#d', el), names, {
    start: pos,
    tone,
    stamps: { left: 'NEXT', right: '♥' },
    front: n => `
      <button class="card-edit" data-edit="${esc(n.id)}" aria-label="Edit">✎</button>
      <p class="card-eyebrow">No. ${names.indexOf(n) + 1}${n.first_used ? ` · since ${esc(longDate(parseDay(n.first_used)))}` : ''}</p>
      <div class="card-center">
        <div class="card-title" style="font-size:clamp(38px,12vw,64px)">${esc(n.name)}</div>
        ${n.pronounce ? `<p class="card-lede" style="opacity:.7;margin-top:8px">/${esc(n.pronounce)}/</p>` : ''}
        <p style="margin-top:18px"><span class="card-tag ${n.status === 'future' ? 'future' : ''}">${esc(n.status === 'future' ? 'a name for the future' : n.status || 'in use')}</span></p>
      </div>`,
    back: n => `
      <p class="card-eyebrow">${esc(n.name)}</p>
      ${n.meaning ? `<p class="card-lede" style="margin-top:14px">${esc(n.meaning)}</p>` : ''}
      ${n.origin ? `<p class="card-body" style="margin-top:16px;opacity:.85"><b style="font-family:var(--display)">Origin.</b> ${esc(n.origin)}</p>` : ''}
      ${n.example ? `<p class="card-body" style="margin-top:12px;font-style:italic;border-left:2px solid var(--accent-2);padding-left:12px">“${esc(n.example)}”</p>` : ''}
      <p class="card-foot" style="padding-bottom:18px">tap to turn back</p>`,
    onSwipe: () => { pos = d.index; },
    end: () => `<div class="deck-end"><p class="empty-orn">❦</p><h3>${names.length ? 'The end… for now.' : 'No names yet'}</h3>
      <p>${names.length ? 'Every name so far. More to come.' : 'Add the very first one.'}</p>${names.length ? '<button class="btn small" data-restart>From the beginning</button>' : ''}</div>`,
  });

  const edit = async n => {
    const fd = await sheet(n ? 'Edit entry' : 'New entry', form(n || {}) + (n ? `<p style="margin-top:14px"><button type="button" class="btn small ghost" id="del">Delete entry</button></p>` : ''), {
      onOpen: f => {
        const del = $('#del', f);
        if (del) del.onclick = async () => {
          if (!confirm(`Delete “${n.name}”?`)) return;
          await db.remove('names', n.id);
          $('[data-cancel]', f).click();
          render(el, ctx);
        };
      },
    });
    if (!fd) return;
    try {
      if (n) await db.update('names', n.id, toRow(fd)); else await db.insert('names', toRow(fd));
      toast('Saved to the dictionary');
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };

  el.onclick = e => {
    const b = e.target.closest('[data-edit]');
    if (b) edit(names.find(n => n.id === b.dataset.edit));
  };
  $('#add', el).onclick = () => edit(null);
  $('#all', el).onclick = async () => {
    const fd = await sheet('Jump to a name', `
      <input type="search" placeholder="Look up a name…" id="q" style="margin-top:10px">
      <div id="jl" style="margin-top:8px;max-height:55dvh;overflow:auto">
        ${names.map((n, k) => `<label class="t-row" data-q="${esc(n.name.toLowerCase())}" style="cursor:pointer"><input type="radio" name="i" value="${k}" hidden><span class="ic" style="font:700 14px var(--display);width:26px;color:var(--ink-3)">${k + 1}</span><span class="tx"><b>${esc(n.name)}</b></span></label>`).join('')}
      </div>`, {
      submit: 'Go',
      onOpen: f => {
        $('#q', f).oninput = e => f.querySelectorAll('[data-q]').forEach(r => (r.hidden = !r.dataset.q.includes(e.target.value.toLowerCase())));
        f.querySelectorAll('[data-q]').forEach(r => r.addEventListener('click', () => setTimeout(() => f.requestSubmit(), 50)));
      },
    });
    if (fd?.get('i') != null) { pos = Number(fd.get('i')); d.go(pos); }
  };
}

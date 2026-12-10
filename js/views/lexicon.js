import { esc, $, $$, sheet, toast, parseDay, longDate, empty } from '../ui.js';

const form = (n = {}) => `
  <label class="f">Name<input type="text" name="name" required value="${esc(n.name)}"></label>
  <label class="f">How it's said<input type="text" name="pronounce" placeholder="e.g. chak-ka-reh" value="${esc(n.pronounce)}"></label>
  <label class="f">First used<input type="date" name="first_used" value="${esc(n.first_used || '')}"></label>
  <label class="f">Origin<textarea name="origin" placeholder="Where did it come from?">${esc(n.origin)}</textarea></label>
  <label class="f">What it means<textarea name="meaning">${esc(n.meaning)}</textarea></label>
  <label class="f">Used in a sentence<input type="text" name="example" value="${esc(n.example)}"></label>
  <label class="f">Status
    <select name="status">
      ${['in use', 'rare', 'retired', 'future'].map(s => `<option ${n.status === s ? 'selected' : ''}>${s}</option>`).join('')}
    </select>
  </label>`;

const toRow = fd => {
  const row = Object.fromEntries(fd);
  row.first_used ||= null;
  return row;
};

export async function render(el, { db }) {
  const names = await db.list('names', { order: 'created_at', asc: true }); // book order, then newest last

  const entry = n => `
    <article class="lex-entry" data-id="${esc(n.id)}" data-q="${esc(`${n.name} ${n.meaning} ${n.origin}`.toLowerCase())}">
      <div class="lex-actions"><button class="icon-btn" data-edit="${esc(n.id)}" aria-label="Edit">✎</button></div>
      <div class="lex-head">
        <span class="lex-word">${esc(n.name)}</span>
        ${n.pronounce ? `<span class="lex-pron">/${esc(n.pronounce)}/</span>` : ''}
        <span class="lex-tag ${esc((n.status || 'in use').replace(' ', '-'))}">${esc(n.status || 'in use')}</span>
      </div>
      ${n.first_used ? `<div class="lex-meta">First recorded ${esc(longDate(parseDay(n.first_used)))}</div>` : ''}
      ${n.meaning ? `<p class="lex-def"><b>1.</b> ${esc(n.meaning)}</p>` : ''}
      ${n.origin ? `<p class="lex-def" style="color:var(--ink-2)"><b>Origin.</b> ${esc(n.origin)}</p>` : ''}
      ${n.example ? `<p class="lex-ex">“${esc(n.example)}”</p>` : ''}
    </article>`;

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">Part I · A 11:11 Publication</p><h2>The Jo Dictionary</h2><p>Every name, in the order it arrived.</p></div>
      <button class="btn small" id="add">+ Name</button>
    </div>
    ${names.length > 4 ? `<input type="search" class="lex-search" placeholder="Look up a name…" id="q">` : ''}
    <div class="card" id="list">
      ${names.length ? names.map(entry).join('') : empty('No names yet', 'Start with the very first thing you called each other.')}
    </div>`;

  const edit = async n => {
    const fd = await sheet(n ? 'Edit entry' : 'New entry', form(n || {}) + (n ? `<p style="margin-top:14px"><button type="button" class="btn small ghost" id="del">Delete entry</button></p>` : ''), {
      onOpen: f => {
        const del = $('#del', f);
        if (del) del.onclick = async () => {
          if (!confirm(`Delete “${n.name}” from the Lexicon?`)) return;
          await db.remove('names', n.id);
          $('[data-cancel]', f).click();
          toast('Entry removed');
          render(el, { db });
        };
      },
    });
    if (!fd) return;
    try {
      if (n) await db.update('names', n.id, toRow(fd));
      else await db.insert('names', toRow(fd));
      toast('Saved to the Lexicon');
      render(el, { db });
    } catch (e) { toast(e.message); }
  };

  $('#add', el).onclick = () => edit(null);
  $$('[data-edit]', el).forEach(b => (b.onclick = () => edit(names.find(n => n.id === b.dataset.edit))));
  const q = $('#q', el);
  if (q) q.oninput = () => {
    const v = q.value.toLowerCase().trim();
    $$('.lex-entry', el).forEach(a => (a.hidden = v && !a.dataset.q.includes(v)));
  };
}

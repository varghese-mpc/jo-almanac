import { esc, $, $$, sheet, toast, longDate } from '../ui.js';
import { confetti } from '../deck.js';

const fresh = new Set(); // slips that should slam their stamp this render

export async function render(el, ctx) {
  const { db, me, refreshBadges, seenKey } = ctx;
  const all = await db.list('permissions', { order: 'created_at', asc: true });
  const serial = new Map(all.map((p, i) => [p.id, String(i + 1).padStart(3, '0')]));
  const by = s => all.filter(p => p.status === s);
  const pending = by('pending'), granted = by('granted'), rejected = by('rejected');
  const byDecided = (a, b) => (a.decided_at < b.decided_at ? 1 : -1);
  granted.sort(byDecided); rejected.sort(byDecided);
  const mine = p => p.author === me.email;

  const stamp = p => p.status === 'pending' ? '' :
    `<div class="pm-stamp ${p.status} ${fresh.has(p.id) ? 'slam' : ''}">${p.status === 'granted' ? 'GRANTED' : 'REJECTED'}</div>`;

  const slip = p => `
    <article class="pm-slip ${p.status}" data-id="${esc(p.id)}" ${p.status !== 'pending' && !mine(p) ? 'data-change="1"' : ''}>
      <div class="pm-meta"><span>Form No. ${serial.get(p.id)}</span><span>${esc(longDate(new Date(p.created_at)))}</span></div>
      <p class="pm-from">Requested by <b>${esc(db.nameOf(p.author))}</b></p>
      <p class="pm-req">${esc(p.request)}</p>
      ${p.note ? `<p class="pm-note">“${esc(p.note)}”</p>` : ''}
      ${p.status !== 'pending' ? `<p class="pm-verdict">${p.verdict_note ? `<b>${esc(db.nameOf(p.author) === me.name ? 'Reply' : 'Your reply')}:</b> ${esc(p.verdict_note)} · ` : ''}${esc(longDate(new Date(p.decided_at || p.created_at)))}</p>` : ''}
      ${stamp(p)}
      ${p.status === 'pending' ? (mine(p)
        ? `<p class="pm-wait">Awaiting approval…</p>
           <div class="pm-actions"><button class="btn small ghost" data-edit="${esc(p.id)}">Edit</button><button class="btn small ghost" data-del="${esc(p.id)}">Withdraw</button></div>`
        : `<input class="pm-reply" maxlength="140" placeholder="Optional reply…">
           <div class="pm-actions big"><button class="btn pm-grant" data-grant="${esc(p.id)}">✓ Grant</button><button class="btn pm-reject" data-reject="${esc(p.id)}">✗ Reject</button></div>`) : ''}
    </article>`;

  const section = (title, list, empty) => `
    <h3 class="pm-h">${title} <span class="pm-count">${list.length}</span></h3>
    ${list.length ? list.map(slip).join('') : `<p class="pm-empty">${empty}</p>`}`;

  el.innerHTML = `
    <div class="pm-head">
      <p class="eyebrow">Official Stationery</p>
      <h2>Permission Booklet</h2>
      <p class="pm-sub">Official Department of Jo &amp; Varghese · Requests must be submitted in good faith (and with puppy eyes)</p>
      <button class="btn" id="add">+ Request permission</button>
    </div>
    ${section('Pending', pending, 'No requests awaiting a ruling.')}
    ${section('Granted ✓', granted, 'Nothing granted yet.')}
    ${section('Rejected ✗', rejected, 'Nothing rejected. Suspicious.')}`;

  const decide = async (id, status, verdict_note) => {
    const p = all.find(x => x.id === id);
    if (!p) return;
    try {
      await db.update('permissions', id, { status, verdict_note: verdict_note || null, decided_at: status === 'pending' ? null : new Date().toISOString() });
    } catch (e) { return toast(e.message); }
    if (status !== 'pending') fresh.add(id);
    if (status === 'granted') { confetti(); toast('Permission granted ♥'); }
    else if (status === 'rejected') toast('Denied. Appeal with chocolate.');
    else toast('Back in the pending tray');
    await render(el, ctx);
    $(`[data-id="${CSS.escape(id)}"]`, el)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    fresh.delete(id);
    refreshBadges();
  };

  const editForm = p => `
    <label class="f">Request<textarea name="request" required maxlength="200" placeholder="May I…">${esc(p?.request || '')}</textarea></label>
    <label class="f">Note (optional)<textarea name="note" maxlength="200" placeholder="Context, bribes, puppy eyes…">${esc(p?.note || '')}</textarea></label>`;

  const edit = async p => {
    const fd = await sheet(p ? 'Edit request' : 'Request permission', editForm(p), { submit: p ? 'Save' : 'Submit' });
    if (!fd) return;
    const row = { request: fd.get('request').trim(), note: fd.get('note').trim() || null };
    try {
      if (p) await db.update('permissions', p.id, row); else await db.insert('permissions', { ...row, status: 'pending' });
      toast(p ? 'Updated' : 'Form submitted. Await the ruling.');
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };

  const change = async p => {
    const opts = [['granted', '✓ Grant'], ['rejected', '✗ Reject'], ['pending', '↺ Back to pending']];
    const fd = await sheet(`Form No. ${serial.get(p.id)}`, `
      <p style="margin:0 0 6px">${esc(p.request)}</p>
      <div class="pm-choices">${opts.map(([v, l]) => `<label><input type="radio" name="status" value="${v}" ${p.status === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <label class="f">Reply (optional)<input name="reply" maxlength="140" value="${esc(p.verdict_note || '')}"></label>`, { submit: 'Update ruling' });
    if (!fd) return;
    const s = fd.get('status');
    if (s !== p.status || (fd.get('reply') || '') !== (p.verdict_note || '')) decide(p.id, s, fd.get('reply').trim());
  };

  el.onclick = async e => {
    if (e.target.closest('#add')) return edit(null);
    const g = e.target.closest('[data-grant],[data-reject]');
    if (g) {
      const reply = $('.pm-reply', g.closest('.pm-slip'))?.value.trim();
      return decide(g.dataset.grant || g.dataset.reject, g.dataset.grant ? 'granted' : 'rejected', reply);
    }
    const ed = e.target.closest('[data-edit]');
    if (ed) return edit(all.find(p => p.id === ed.dataset.edit));
    const d = e.target.closest('[data-del]');
    if (d) { if (!confirm('Withdraw this request?')) return; await db.remove('permissions', d.dataset.del); toast('Withdrawn'); return render(el, ctx); }
    const c = e.target.closest('[data-change]');
    if (c && !e.target.closest('input,button')) return change(all.find(p => p.id === c.dataset.id));
  };

  // mark my decided requests as seen
  try { localStorage.setItem(seenKey('permits'), new Date().toISOString()); } catch {}
  refreshBadges();

  let t;
  return db.subscribe('permissions', () => { clearTimeout(t); t = setTimeout(() => el.isConnected && !document.querySelector('#sheet-root.open') && !document.activeElement?.classList?.contains('pm-reply') && render(el, ctx), 500); });
}

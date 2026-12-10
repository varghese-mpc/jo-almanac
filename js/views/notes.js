import { esc, $, sheet, toast, timeAgo } from '../ui.js';
import { deck } from '../deck.js';

const COLORS = { yellow: '#ffd95a', pink: '#fcc79a', blue: '#fff0a6', green: '#e8d27a' };
const justRead = new Set(); // keep the "new" tag during this visit

const form = () => `
  <label class="f">Your note<textarea name="body" required maxlength="280" placeholder="Something for them to find…" style="font:600 24px/1.2 var(--hand)"></textarea></label>
  <label class="f">Paper</label>
  <div class="color-pick">
    ${Object.entries(COLORS).map(([k, v], i) => `<label><input type="radio" name="color" value="${k}" ${i === 0 ? 'checked' : ''}><span style="background:${v}"></span></label>`).join('')}
  </div>`;

export async function render(el, ctx) {
  const { db, me, refreshBadges } = ctx;
  const notes = await db.list('notes');
  const other = me.name === 'Jo' ? 'Varghese' : 'Jo';
  const forMe = notes.filter(n => n.author !== me.email);
  const fromMe = notes.filter(n => n.author === me.email);
  const unreadIds = forMe.filter(n => !n.read_at).map(n => n.id);
  unreadIds.forEach(id => justRead.add(id));
  // unread first, then newest
  forMe.sort((a, b) => (justRead.has(b.id) - justRead.has(a.id)) || (a.created_at < b.created_at ? 1 : -1));

  const tilt = id => (([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 7) - 3) * 0.8;

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">The fridge door</p><h2>Notes for you</h2></div>
      <button class="btn small" id="add">✎ Leave one</button>
    </div>
    <div id="d"></div>
    <h3 style="font-size:17px;margin-top:26px">Left by you, for ${esc(other)}</h3>
    ${fromMe.length ? `<div class="mini-board">${fromMe.map(n => `
      <div class="sticky ${esc(COLORS[n.color] ? n.color : 'yellow')}" style="--r:${tilt(n.id)}deg">
        <button class="del" data-del="${esc(n.id)}" aria-label="Remove">×</button>
        <span class="body">${esc(n.body)}</span>
        <div class="sig"><span>${esc(timeAgo(n.created_at))}</span><span>${n.read_at ? 'seen ✓' : 'not yet'}</span></div>
      </div>`).join('')}</div>` : `<p style="color:var(--ink-3);font-style:italic;margin-top:6px">Nothing yet. Leave something for ${esc(other)} to find.</p>`}`;

  deck($('#d', el), forMe, {
    tone: n => (COLORS[n.color] ? n.color : 'yellow'),
    stamps: { left: 'NEXT', right: '♥' },
    front: n => `
      ${justRead.has(n.id) ? '<span class="unread-dot" style="position:absolute;top:16px;right:16px">new</span>' : ''}
      <div class="card-center" style="text-align:left">
        <p style="font:600 clamp(30px,9vw,44px)/1.15 var(--hand);color:#3a2e1e;white-space:pre-wrap;margin:0">${esc(n.body)}</p>
      </div>
      <p class="card-foot" style="color:#3a2e1e">— ${esc(db.nameOf(n.author))}, ${esc(timeAgo(n.created_at))}</p>`,
    end: () => `<div class="deck-end"><p class="empty-orn">✎</p><h3>${forMe.length ? "That's every note" : 'Nothing on the door yet'}</h3>
      <p>${forMe.length ? `Write one back to ${esc(other)}?` : `Check back later. ${esc(other)} might leave something.`}</p>
      ${forMe.length ? '<button class="btn small ghost" data-restart>Read again</button>' : ''}</div>`,
  });

  const add = async () => {
    const fd = await sheet(`A note for ${other}`, form(), { submit: 'Stick it' });
    if (!fd) return;
    try {
      await db.insert('notes', { body: fd.get('body').trim(), color: fd.get('color') });
      toast(`Stuck on the door for ${other}`);
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };
  el.onclick = async e => {
    if (e.target.closest('#add')) return add();
    const d = e.target.closest('[data-del]');
    if (d) { await db.remove('notes', d.dataset.del); render(el, ctx); }
  };

  if (unreadIds.length) {
    const now = new Date().toISOString();
    await Promise.all(unreadIds.map(id => db.update('notes', id, { read_at: now })));
    refreshBadges();
  }

  let t;
  return db.subscribe('notes', () => { clearTimeout(t); t = setTimeout(() => el.isConnected && !document.querySelector('#sheet-root.open') && render(el, ctx), 600); });
}

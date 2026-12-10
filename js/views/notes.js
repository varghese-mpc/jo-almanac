import { esc, $, $$, sheet, toast, timeAgo, empty } from '../ui.js';

const justRead = new Set(); // keep the 'new' tag visible during this visit
const COLORS = { yellow: '#f7e08a', pink: '#f4c1c1', blue: '#c6dde6', green: '#cfe0b5', cream: '#fbf3dc' };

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

  const tilt = id => (([...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 7) - 3) * 0.8;
  const card = (n, mine) => `
    <div class="sticky ${esc(COLORS[n.color] ? n.color : 'yellow')}" style="--r:${tilt(n.id)}deg">
      ${!mine && (!n.read_at || justRead.has(n.id)) ? '<span class="unread-dot">new</span>' : ''}
      ${mine ? `<button class="del" data-del="${esc(n.id)}" aria-label="Remove note">×</button>` : ''}
      <span class="body">${esc(n.body)}</span>
      <div class="sig"><span>— ${esc(db.nameOf(n.author))}</span><span>${mine ? (n.read_at ? 'seen ✓' : 'not seen yet') : esc(timeAgo(n.created_at))}</span></div>
    </div>`;

  el.innerHTML = `
    <div class="sec-head">
      <div><p class="eyebrow">Part IV</p><h2>The Fridge Door</h2><p>Sticky notes left for each other.</p></div>
      <button class="btn small" id="add">+ Note</button>
    </div>

    <h3 style="font-size:19px;margin-top:6px">For you, from ${esc(other)}</h3>
    ${forMe.length ? `<div class="board">${forMe.map(n => card(n, false)).join('')}</div>` :
      `<p style="color:var(--ink-3);font-style:italic">Nothing on the door from ${esc(other)} yet. Check back later.</p>`}

    <p class="orn">❦</p>

    <h3 style="font-size:19px">Left by you</h3>
    ${fromMe.length ? `<div class="board">${fromMe.map(n => card(n, true)).join('')}</div>` :
      empty('Your side of the door is empty', `Leave something for ${other} to find.`, '<button class="btn small" id="add2">Write a note</button>')}
  `;

  const add = async () => {
    const fd = await sheet(`A note for ${other}`, form(), { submit: 'Stick it' });
    if (!fd) return;
    try {
      await db.insert('notes', { body: fd.get('body').trim(), color: fd.get('color') });
      toast(`Stuck on the door for ${other}`);
      render(el, ctx);
    } catch (e) { toast(e.message); }
  };
  $('#add', el).onclick = add;
  const a2 = $('#add2', el);
  if (a2) a2.onclick = add;

  $$('[data-del]', el).forEach(b => (b.onclick = async () => {
    await db.remove('notes', b.dataset.del);
    render(el, ctx);
  }));

  // Mark the notes for me as read (the "new" tags stay until next visit).
  if (unreadIds.length) {
    unreadIds.forEach(id => justRead.add(id));
    const now = new Date().toISOString();
    await Promise.all(unreadIds.map(id => db.update('notes', id, { read_at: now })));
    refreshBadges();
  }

  let t;
  return db.subscribe('notes', () => { clearTimeout(t); t = setTimeout(() => el.isConnected && render(el, ctx), 400); });
}

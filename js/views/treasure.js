import { esc, $, sheet, toast, parseDay, longDate, isoDay, timeAgo, wirePhotoPreview, lightbox } from '../ui.js';
import { todayIST } from '../db.js';
import { deck, confetti } from '../deck.js';
import { startTour } from '../tour.js';
import { mountPushRow } from '../push.js';

const daysUntil = d => Math.round((parseDay(d) - parseDay(todayIST())) / 86400000);

const plantForm = other => {
  const tomorrow = new Date(Date.now() + 86400e3);
  return `
  <p style="color:var(--ink-2);margin:6px 0 0">A gift for <b>${esc(other)}</b>. They can't see what's inside until the day comes, and the database enforces that too.</p>
  <div class="kind-pick">
    <label><input type="radio" name="kind" value="dated" checked>📅 <b>Locked chest</b><small>They see it now, with a countdown. Opens on the date.</small></label>
    <label><input type="radio" name="kind" value="hidden">🗺 <b>Hidden</b><small>Invisible until that day. They find it only by opening the almanac.</small></label>
  </div>
  <label class="f">Unlocks on<input type="date" name="unlock_on" required value="${isoDay(tomorrow)}" min="${todayIST()}"></label>
  <label class="f">On the chest<input type="text" name="title" maxlength="60" placeholder="For a rainy day" required></label>
  <label class="f">A hint (optional)<input type="text" name="hint" maxlength="100" placeholder="Something about Mumbai…"></label>
  <label class="f">Inside: your message<textarea name="body" placeholder="The gift itself: a letter, a coupon, a promise…"></textarea></label>
  <label class="file-btn">📷 Add a photo<input type="file" name="photo" accept="image/*"></label>
  <div class="photo-preview"></div>
  <label class="f">A link (optional)<input type="text" name="link" placeholder="A song, a booking, a video…"></label>`;
};

export async function render(el, ctx) {
  const { db, me, refreshBadges, isJo, gift } = ctx;
  const giftRow = await db.get('records', 'gift-book').catch(() => null);
  const [all, hidden, otherM] = await Promise.all([db.treasures(), db.hiddenCount(), db.otherMember()]);
  const other = otherM?.name || (me.name === 'Jo' ? 'Varghese' : 'Jo');
  const mine = all.filter(t => t.recipient === me.email);
  const planted = all.filter(t => t.author === me.email);
  const urls = {};
  await Promise.all(all.filter(t => t.content?.photo).map(async t => (urls[t.id] = await db.treasurePhotoUrl(t.content.photo))));

  // Waiting to be opened first, then locked ones by date, then memories.
  const rank = t => (t.unlocked && !t.opened_at ? 0 : !t.unlocked ? 1 : 2);
  mine.sort((a, b) => rank(a) - rank(b) || (a.unlock_on < b.unlock_on ? -1 : 1));

  const inside = t => {
    const c = t.content || {};
    return `
      ${urls[t.id] ? `<div class="t-photo" data-photo="${esc(t.id)}" style="background-image:url('${esc(urls[t.id])}')"></div>` : ''}
      <p class="card-eyebrow">${esc(t.title || 'A treasure')} · from ${esc(db.nameOf(t.author))}</p>
      ${c.body ? `<p class="card-lede" style="margin-top:12px;white-space:pre-wrap">${esc(c.body)}</p>` : ''}
      ${c.link ? `<a class="btn small card-cta" href="${esc(/^https?:/i.test(c.link) ? c.link : 'https://' + c.link)}" target="_blank" rel="noopener">Open the link ↗</a>` : ''}
      <p class="card-foot">${t.opened_at ? `Opened ${esc(longDate(new Date(t.opened_at)))}` : 'Just opened ♥'}</p>`;
  };

  el.innerHTML = `
    <div class="sec-head">
      <div><h2>For you</h2></div>
      <button class="btn small" id="plant">🎁 Hide one</button>
    </div>
    ${gift?.pending ? '' : `<a class="gift-welcome-card" href="#/book"><span class="ic">📖</span><span><b>The Jo Dictionary — your birthday book</b>Tap to read it again</span></a>`}
    ${isJo ? '' : `<p style="margin:10px 0 0"><a class="btn small ghost" href="#/gift?preview=1" style="text-decoration:none">▶ Preview Jo's gift</a></p><p class="gift-status">Gift gate: ${giftRow?.data?.opened_at ? `opened ✓ ${esc(timeAgo(giftRow.data.opened_at))} (${esc(new Date(giftRow.data.opened_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }))})` : 'waiting for Jo'}</p>${giftRow ? '<p><button class="btn small ghost" id="gift-reset">↺ Reset Jo&#39;s gift</button></p>' : ''}`}
    <div id="d"></div>
    ${hidden ? `<p class="teaser">✦ ${hidden === 1 ? 'One more treasure is' : `${hidden} more treasures are`} hidden somewhere in the calendar.<br>Open the almanac every day…</p>` : ''}
    <div class="treasure-list">
      <h3 style="font-size:17px">Hidden by you, for ${esc(other)}</h3>
      ${planted.length ? planted.map(t => `
        <div class="t-row">
          <span class="ic">${t.opened_at ? '💝' : t.unlocked ? '🎁' : t.kind === 'hidden' ? '🗺' : '🔒'}</span>
          <span class="tx"><b>${esc(t.title || 'Untitled')}</b>
            <span>${t.kind === 'hidden' ? 'Hidden' : 'Locked'} until ${esc(longDate(parseDay(t.unlock_on)))} ·
            ${t.opened_at ? 'opened ✓' : t.unlocked ? 'waiting to be opened' : `${daysUntil(t.unlock_on)} days to go`}</span></span>
          <button class="icon-btn" data-remove="${esc(t.id)}" aria-label="Remove">🗑</button>
        </div>`).join('') : `<p style="color:var(--ink-3);font-style:italic;margin-top:6px">Nothing hidden yet. Plant something for ${esc(other)} to find on a random Tuesday.</p>`}
    </div>
    <p class="replay-tour"><a id="replay-tour">Replay the tour</a></p>
    <div id="push-row"></div>`;
  mountPushRow($('#push-row', el), db);

  deck($('#d', el), mine, {
    tone: t => (t.opened_at ? 'cream' : t.unlocked ? 'gold' : 'ink'),
    stamps: { left: 'LATER', right: '♥' },
    front: t => {
      if (t.opened_at) return inside(t);
      if (t.unlocked) return `<div class="card-center">
          <p class="card-eyebrow">${t.kind === 'hidden' ? 'You found a hidden treasure!' : 'It\'s time'}</p>
          <div class="chest glow" style="margin:26px 0 18px">🎁</div>
          <div class="card-title" style="font-size:34px">${esc(t.title || 'A treasure')}</div>
          <p class="card-lede" style="margin-top:12px">from ${esc(db.nameOf(t.author))}. Tap to open.</p></div>`;
      const n = daysUntil(t.unlock_on);
      return `<div class="card-center">
          <p class="card-eyebrow">Locked</p>
          <div class="chest" style="margin:22px 0 12px">🔒</div>
          <div class="card-title" style="font-size:32px">${esc(t.title || 'A treasure')}</div>
          ${t.hint ? `<p class="card-lede" style="margin-top:10px;opacity:.8">“${esc(t.hint)}”</p>` : ''}
          <div class="countdown">${n} ${n === 1 ? 'day' : 'days'}</div>
          <p class="card-eyebrow" style="margin-top:8px">Opens ${esc(longDate(parseDay(t.unlock_on)))}</p></div>`;
    },
    back: t => (t.unlocked && !t.opened_at ? inside(t) : null),
    onTap: (t, e, card) => {
      const ph = e.target.closest('[data-photo]');
      if (ph) { lightbox([urls[ph.dataset.photo]]); return true; }
      if (!t.unlocked) {
        const c = card.querySelector('.chest');
        c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
        toast(`Patience… ${daysUntil(t.unlock_on)} more ${daysUntil(t.unlock_on) === 1 ? 'day' : 'days'}`);
        return true;
      }
      if (!t.opened_at && !card.classList.contains('flipped')) {
        card.classList.add('flipped');
        confetti();
        t.opened_at = new Date().toISOString();
        db.openTreasure(t.id).then(refreshBadges);
        return true;
      }
      return !card.classList.contains('flippable');
    },
    end: () => `<div class="deck-end"><p class="empty-orn">🗝</p><h3>${mine.length ? 'The chest is empty… for now' : 'No treasures yet'}</h3>
      <p>${hidden ? 'But some are hidden in the days ahead.' : `Maybe ${esc(other)} is planning something.`}</p>
      ${mine.length ? '<button class="btn small ghost" data-restart>Look again</button>' : ''}</div>`,
  });

  el.onclick = async e => {
    if (e.target.closest('#plant')) {
      const fd = await sheet(`Hide a treasure for ${other}`, plantForm(other), { submit: 'Hide it', onOpen: f => wirePhotoPreview(f) });
      if (!fd) return;
      try {
        if (!otherM) throw new Error('The other person is not set up yet');
        const file = fd.get('photo');
        await db.plantTreasure({
          recipient: otherM.email, kind: fd.get('kind'), unlock_on: fd.get('unlock_on'),
          title: fd.get('title').trim(), hint: fd.get('hint').trim() || null,
          body: fd.get('body').trim() || null, link: fd.get('link').trim() || null,
          file: file && file.size ? file : null,
        });
        toast(fd.get('kind') === 'hidden' ? 'Hidden. They will never see it coming.' : 'Locked in the chest 🔒');
        render(el, ctx);
      } catch (err) { toast(err.message); }
    }
    if (e.target.closest('#replay-tour')) { startTour({ preview: true }); return; }
    if (e.target.closest('#gift-reset')) {
      if (!confirm('Wrap up the gift again? She will see the unwrap screen next time she opens the almanac.')) return;
      try { await db.remove('records', 'gift-book'); toast('Gift wrapped again 🎁'); render(el, ctx); } catch (err) { toast(err.message); }
      return;
    }
    const rm = e.target.closest('[data-remove]');
    if (rm && confirm('Remove this treasure?')) {
      await db.removeTreasure(planted.find(t => t.id === rm.dataset.remove));
      render(el, ctx);
    }
  };
}

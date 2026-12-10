// "Find": a dating-app parody where Jo swipes through (only) Varghese's profiles.
import { esc, $, $$, sheet, toast, wirePhotoPreview } from '../ui.js';
import { deck, confetti } from '../deck.js';

const DISTANCES = ['0 km away — already in your heart', 'Closer than you think', '2 km away (in your kitchen, probably)', 'Lives rent-free in your head', 'Right behind you. Don\'t turn around.'];
const BIOS = ['Fluent in sarcasm and chai. Will steal your fries.', 'Looking for someone who laughs at my jokes (even the bad ones).', 'Professional overthinker. Amateur cook. Full-time yours.', 'Swipe right if you like good food and bad puns.', 'Will say "five minutes" and mean twenty.'];
const PROMPTS = [['My most irrational fear', 'Running out of snacks at midnight.'], ['I\'m weirdly good at', 'Finding the exact moment Jo says "I\'m not hungry".'], ['The way to win me over', 'Say "let\'s order in" and mean it.'], ['Typical Sunday', 'Pretending to be productive. Then a nap.']];
const pick = a => a[Math.floor(Math.random() * a.length)];

export async function render(el, { db, me, isJo }) {
  const sess = await db.session().catch(() => null);
  const myId = sess?.user?.id || me.email;
  let suitors = [], swipes = [], urls = {};
  const load = async () => {
    [suitors, swipes] = await Promise.all([db.list('suitors', { asc: true }), db.list('suitor_swipes').catch(() => [])]);
    await Promise.all(suitors.map(async s => { if (!urls[s.id]) urls[s.id] = await db.photoUrl(s.photo); }));
    // decode up front so cards don't pop in
    await Promise.all(suitors.map(s => { const i = new Image(); i.src = urls[s.id]; return i.decode ? i.decode().catch(() => {}) : 0; }));
  };
  await load();

  el.innerHTML = `
    <div class="sec-head"><div><p class="eyebrow">Singles near you</p><h2>Find new guys</h2></div></div>
    <p class="find-sub">Unsatisfied with the current one? Browse other options near you.</p>
    <p class="find-stats" id="f-stats"></p>
    <div id="f-deck"></div>
    ${isJo ? '' : '<div id="f-manage"></div>'}`;

  let q = [], d = null;
  const mine = () => swipes.filter(s => s.user_id === myId);
  const likedByMe = () => new Set(mine().filter(s => s.liked).map(s => s.suitor_id));
  const likedByJo = () => new Set(swipes.filter(s => s.liked && s.user_id !== myId).map(s => s.suitor_id));
  const stats = () => {
    const l = likedByMe().size;
    $('#f-stats', el).textContent = suitors.length ? `${suitors.length - l} waiting · ${l} matched` : '';
  };
  const buildQueue = () => { const l = likedByMe(); q = suitors.filter(s => !l.has(s.id)); };

  const front = s => `
    <div class="fp" style="background-image:url('${esc(urls[s.id])}')">
      ${!isJo && likedByJo().has(s.id) ? '<span class="fp-liked">♥ Jo liked</span>' : ''}
      <div class="fp-info">
        <h3>${esc(s.name || 'Varghese')}${s.age ? `, <span>${esc(s.age)}</span>` : ''}</h3>
        ${s.distance ? `<p class="fp-dist">📍 ${esc(s.distance)}</p>` : ''}
        ${s.bio ? `<p class="fp-bio">${esc(s.bio)}</p>` : ''}
      </div>
    </div>`;
  const backFace = s => (s.prompt || s.answer) ? `<div class="fp-back"><p class="card-eyebrow">${esc(s.prompt || 'About me')}</p><p class="fp-ans">${esc(s.answer || '…')}</p></div>` : null;

  function matchOverlay() {
    const o = document.createElement('div');
    o.className = 'match-overlay';
    o.innerHTML = `<div class="match-in"><h2>It's a match!</h2><p>Jo &amp; Varghese 💛</p></div>`;
    document.body.append(o);
    confetti(); setTimeout(confetti, 700);
    const close = () => { o.classList.add('out'); setTimeout(() => o.remove(), 300); };
    o.onclick = close;
    setTimeout(close, 2800);
  }

  async function onSwipe(dir, s) {
    const k = q.findIndex(x => x.id === s.id);
    if (k < 0) return;
    const liked = dir === 'right';
    if (liked) {
      q.splice(k, 1);
      swipes = swipes.filter(x => !(x.suitor_id === s.id && x.user_id === myId)).concat({ suitor_id: s.id, user_id: myId, liked: true });
      matchOverlay();
      db.upsert('suitor_swipes', { suitor_id: s.id, user_id: myId, liked: true }).catch(e => toast(e.message));
    } else {
      q.push(q.splice(k, 1)[0]);
      toast(pick(['No other guys available in your area. Try again 😌', 'Nobody else nearby. Funny, that.', 'Swipe left all you like. He\'s still here 😌']));
    }
    stats();
    d.update(q.slice(), true);
    d.go(k);
  }

  function mountDeck() {
    buildQueue();
    d = deck($('#f-deck', el), q, {
      tone: () => 'photo',
      stamps: { left: 'NOPE', right: 'LIKE' },
      front, back: backFace, onSwipe,
      end: () => `<div class="deck-end"><p class="empty-orn">💛</p><h3>${suitors.length ? 'You\'ve matched with every available guy.' : 'No profiles yet'}</h3><p>${suitors.length ? 'Coincidence? 💛' : 'Check back soon.'}</p></div>`,
    });
    stats();
  }
  mountDeck();

  async function renderManage() {
    const box = $('#f-manage', el);
    if (!box) return;
    const lj = likedByJo();
    box.innerHTML = `
      <div class="treasure-list">
        <h3 style="font-size:17px">Your profiles</h3>
        <p><button class="btn small" id="f-add">+ Add a profile</button></p>
        ${suitors.map(s => `<div class="t-row"><img class="f-thumb" src="${esc(urls[s.id])}" alt="">
          <span class="tx"><b>${esc(s.name || 'Varghese')}${s.age ? ', ' + esc(s.age) : ''} ${lj.has(s.id) ? '<span class="f-heart">♥</span>' : ''}</b><span>${esc(s.bio || '')}</span></span>
          <button class="icon-btn" data-del="${esc(s.id)}" aria-label="Delete">🗑</button></div>`).join('') || '<p style="color:var(--ink-3);font-style:italic">None yet.</p>'}
      </div>`;
    $('#f-add', box).onclick = add;
  }

  async function add() {
    const fd = await sheet('Add a profile', `
      <label class="file-btn">📷 Photo(s) — pick several for quick profiles<input type="file" name="photo" accept="image/*" multiple></label>
      <div class="photo-preview"></div>
      <label class="f">Name<input type="text" name="name" value="Varghese" maxlength="40"></label>
      <label class="f">Age<input type="number" name="age" min="18" max="99" placeholder="31"></label>
      <label class="f">Distance<input type="text" name="distance" maxlength="80" placeholder="0 km away — already in your heart"></label>
      <label class="f">Bio<textarea name="bio" maxlength="200"></textarea></label>
      <label class="f">Prompt<input type="text" name="prompt" maxlength="60" placeholder="My most irrational fear"></label>
      <label class="f">Answer<input type="text" name="answer" maxlength="140"></label>`,
      { submit: 'Publish', onOpen: f => wirePhotoPreview(f, true) });
    if (!fd) return;
    const files = fd.getAll('photo').filter(f => f && f.size);
    if (!files.length) return toast('A profile needs a photo 📷');
    try {
      for (const f of files) {
        const [dp, da] = pick(PROMPTS);
        const prompt = fd.get('prompt')?.trim() || dp;
        const ans = fd.get('answer')?.trim() || da;
        await db.insert('suitors', {
          photo: await db.uploadPhoto(f),
          name: fd.get('name')?.trim() || 'Varghese',
          age: parseInt(fd.get('age'), 10) || 28 + Math.floor(Math.random() * 7),
          distance: fd.get('distance')?.trim() || pick(DISTANCES),
          bio: fd.get('bio')?.trim() || pick(BIOS),
          prompt: files.length > 1 ? dp : prompt, answer: files.length > 1 ? da : ans,
        });
      }
      toast(files.length > 1 ? `${files.length} profiles live 🔥` : 'Profile live 🔥');
      await refresh();
    } catch (e) { toast(e.message || 'Could not save'); }
  }

  async function refresh() { await load(); d?.destroy?.(); mountDeck(); renderManage(); }

  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-del]');
    if (!b || !confirm('Delete this profile?')) return;
    const s = suitors.find(x => x.id === b.dataset.del);
    try { await db.remove('suitors', b.dataset.del); if (s) await db.removePhoto(s.photo).catch(() => {}); await refresh(); } catch (er) { toast(er.message); }
  });
  renderManage();
}

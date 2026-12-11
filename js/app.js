import { db, isPreview } from './db.js';
import { $, $$, esc, fullDate, toast } from './ui.js';
import * as today from './views/today.js';
import * as lexicon from './views/lexicon.js';
import * as firsts from './views/firsts.js';
import * as permissions from './views/permissions.js';
import * as moments from './views/moments.js';
import * as notes from './views/notes.js';
import * as records from './views/records.js';
import * as importer from './views/import.js';
import * as treasure from './views/treasure.js';
import * as book from './views/book.js';
import * as us from './views/us.js';
import * as find from './views/find.js';
import * as giftView from './views/gift.js';
import { startTour, tourDone } from './tour.js';

const views = { today, lexicon, firsts, permissions, us, find, records, treasure, book, import: importer };
const view = $('#view');
let me = null;

// ---------- birthday gift gate (Jo only) ----------
const JO_EMAIL = 'jomolyohannanjo@gmail.com';
const isJo = u => !!u && (u.email?.toLowerCase() === JO_EMAIL || (isPreview && u.email === 'a@preview'));
const gift = {
  pending: false, unwrapped: false,
  async finish() {
    try { await db.upsert('records', { id: 'gift-book', data: { opened_at: new Date().toISOString() } }); } catch (e) { console.error(e); }
    gift.pending = false;
    $('#tabs').hidden = false;
    toast('Happy birthday, Jo ♥ The whole almanac is yours now');
    if (location.hash === '#/today') route(); else location.hash = '#/today';
    runTour();
  },
};

$('#kicker').textContent = fullDate(new Date());

// Start the tour once the Today view and tab bar are visible behind it.
function runTour(opts = {}, tries = 0) {
  setTimeout(() => {
    if (document.body.classList.contains('book-full') || $('#tabs').hidden || !$('#view').children.length) {
      if (tries < 15) runTour(opts, tries + 1);
      return;
    }
    startTour(opts);
  }, tries ? 300 : 900);
}
const demoGift = { pending: true, finish() {
  toast('Happy birthday, Jo ♥ The whole almanac is yours now');
  location.hash = '#/today';
  runTour({ preview: true, onDone: () => { location.hash = '#/treasure'; } });
} };

// ---------- unread badges ----------
export const seenKey = what => `almanac-seen-${what}-${me?.email}`;
export async function refreshBadges() {
  if (!me) return;
  try {
    const [m, n, t, pm] = await Promise.all([db.list('moments'), db.list('notes'), db.treasures().catch(() => []), db.list('permissions').catch(() => [])]);
    const lastSeen = localStorage.getItem(seenKey('moments')) || '1970';
    const newMoments = m.filter(x => x.author !== me.email && x.created_at > lastSeen).length;
    const newNotes = n.filter(x => x.author !== me.email && !x.read_at).length;
    setBadge('us', newMoments + newNotes);
    setBadge('treasure', t.filter(x => x.recipient === me.email && x.unlocked && !x.opened_at).length);
    const pSeen = localStorage.getItem(seenKey('permits')) || '1970';
    setBadge('permissions', pm.filter(x => x.status === 'pending' && x.author !== me.email).length + pm.filter(x => x.author === me.email && x.status !== 'pending' && x.decided_at > pSeen).length);
    return { newMoments, newNotes };
  } catch { /* offline: ignore */ }
}
function setBadge(name, n) {
  const b = $('#badge-' + name);
  b.hidden = !n;
  b.textContent = n > 9 ? '9+' : n;
}

// ---------- router ----------
let cleanup = null;
async function route() {
  let name = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) || 'today';
  if (/^#\/?us\?seg=notes/.test(location.hash)) { try { localStorage.setItem('almanac-us-seg', 'notes'); } catch {} } // from a push notification
  const demo = !isJo(me) && /\?preview=1/.test(location.hash) && (name === 'gift' || name === 'book'); // Varghese's dry run, never saved
  if (name === 'moments' || name === 'notes') { // old routes now live inside the Us tab
    try { localStorage.setItem('almanac-us-seg', name); } catch {}
    return location.replace('#/us');
  }
  const gated = !demo && gift.pending && !(name === 'book' && gift.unwrapped);
  if (gated) name = 'gift';
  const v = (gated || name === 'gift') ? giftView : (views[name] || today);
  $('#tabs').hidden = gated || demo || name === 'book';
  if (name !== 'book' && name !== 'gift') sessionStorage.setItem('almanac-prev', location.hash || '#/today');
  document.body.dataset.route = name;
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === name || (name === 'records' && a.dataset.tab === 'today') || (name === 'book' && a.dataset.tab === 'lexicon')));
  if (typeof cleanup === 'function') cleanup();
  view.innerHTML = '<div class="skel" aria-busy="true"><div class="skel-line"></div><div class="skel-line big"></div><div class="skel-card"></div><p class="loading">Turning the pages…</p></div>';
  window.scrollTo(0, 0);
  try {
    const div = document.createElement('div');
    div.className = 'view-enter';
    cleanup = await v.render(div, { db, me, refreshBadges, seenKey, gift: demo ? demoGift : gift, isJo: isJo(me), onUnwrap: () => { if (demo) location.hash = '#/book?preview=1'; else { gift.unwrapped = true; if (location.hash === '#/book') route(); else location.hash = '#/book'; } } });
    view.replaceChildren(div);
  } catch (e) {
    console.error(e);
    view.innerHTML = '<div class="empty"><p class="empty-orn">♡</p><h3>This page lost its place</h3><p>Check your connection and try once more. Nothing has been lost.</p><button class="btn" id="retry">Try again</button></div>';
    $('#retry').onclick = route;
  }
  refreshBadges();
}

// ---------- invite link (#/join/<code>) ----------
// The magic-link redirect drops the hash, so stash the code first.
const INVITE_KEY = 'almanac-invite';
{
  const m = location.hash.match(/^#\/?join\/([^/?#]+)/);
  if (m) {
    try { localStorage.setItem(INVITE_KEY, decodeURIComponent(m[1])); } catch {}
    history.replaceState(null, '', location.pathname + location.search);
  }
}
const storedInvite = () => { try { return localStorage.getItem(INVITE_KEY); } catch { return null; } };

// ---------- login ----------
function showLogin(msg = '') {
  $('#tabs').hidden = true;
  const invited = !!storedInvite();
  view.innerHTML = `
    <div class="login card">
      <p class="eyebrow">${invited ? 'A private invitation' : 'Members only'}</p>
      <h2 style="margin:8px 0 6px">${invited ? 'Welcome, Jo ♥' : 'Two readers, one almanac.'}</h2>
      <p>Enter your email and password. No password? Leave it empty and we'll email you a magic link.</p>
      <form id="login-form">
        <input type="email" name="email" required placeholder="you@example.com" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false">
        <input type="password" name="password" placeholder="Password (optional)" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" style="margin-top:10px">
        <button class="btn" style="width:100%;margin-top:12px">Open the almanac</button>
      </form>
      ${msg ? `<p style="margin-top:14px">${esc(msg)}</p>` : ''}
    </div>`;
  $('#login-form').onsubmit = async e => {
    e.preventDefault();
    const email = new FormData(e.target).get('email').trim().toLowerCase();
    const password = new FormData(e.target).get('password') || '';
    try {
      if (await db.signIn(email, password) === 'in') return location.reload();
      showLogin('Check your inbox — the link opens the almanac.');
    } catch (err) { toast(err.message); }
  };
}

// ---------- boot ----------
async function boot() {
  me = await db.me();
  if (!me) return showLogin();
  if (me.notMember && storedInvite()) {
    try {
      const who = await db.claimInvite(storedInvite());
      if (who) { localStorage.removeItem(INVITE_KEY); location.reload(); return; }
    } catch (e) { console.error(e); }
  }
  if (me.notMember) {
    showLogin(`${me.email} isn't on the guest list yet. Try the email you were invited with.`);
    return;
  }
  if (isPreview) {
    const bar = document.createElement('div');
    bar.className = 'preview-bar';
    bar.innerHTML = `<span><b>Preview mode</b> — saved in this browser only. Viewing as <b>${esc(me.name)}</b>.</span><button class="btn small ghost">Switch</button>`;
    bar.querySelector('button').onclick = () => db.switchUser();
    $('.masthead').after(bar);
  }
  if (isJo(me)) {
    try { gift.pending = !(await db.get('records', 'gift-book'))?.data?.opened_at; } catch (e) { console.error(e); gift.pending = false; }
  }
  window.addEventListener('hashchange', route);
  db.subscribe('moments', refreshBadges);
  db.subscribe('notes', refreshBadges);
  db.subscribe('permissions', refreshBadges);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBadges(); });
  route();
  if (isJo(me) && !gift.pending && !tourDone()) runTour();
}

boot();

import { db, isPreview } from './db.js';
import { $, $$, esc, fullDate, toast } from './ui.js';
import * as today from './views/today.js';
import * as lexicon from './views/lexicon.js';
import * as firsts from './views/firsts.js';
import * as moments from './views/moments.js';
import * as notes from './views/notes.js';
import * as records from './views/records.js';
import * as importer from './views/import.js';
import * as treasure from './views/treasure.js';
import * as book from './views/book.js';

const views = { today, lexicon, firsts, moments, notes, records, treasure, book, import: importer };
const view = $('#view');
let me = null;

$('#kicker').textContent = fullDate(new Date());

// ---------- unread badges ----------
export const seenKey = what => `almanac-seen-${what}-${me?.email}`;
export async function refreshBadges() {
  if (!me) return;
  try {
    const [m, n, t] = await Promise.all([db.list('moments'), db.list('notes'), db.treasures().catch(() => [])]);
    const lastSeen = localStorage.getItem(seenKey('moments')) || '1970';
    const newMoments = m.filter(x => x.author !== me.email && x.created_at > lastSeen).length;
    const newNotes = n.filter(x => x.author !== me.email && !x.read_at).length;
    setBadge('moments', newMoments);
    setBadge('notes', newNotes);
    setBadge('treasure', t.filter(x => x.recipient === me.email && x.unlocked && !x.opened_at).length);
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
  const name = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'today';
  const v = views[name] || today;
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === name || (name === 'records' && a.dataset.tab === 'today') || (name === 'book' && a.dataset.tab === 'lexicon')));
  if (typeof cleanup === 'function') cleanup();
  view.innerHTML = '<p class="loading">Turning the pages…</p>';
  window.scrollTo(0, 0);
  try {
    const div = document.createElement('div');
    div.className = 'view-enter';
    cleanup = await v.render(div, { db, me, refreshBadges, seenKey });
    view.replaceChildren(div);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty"><p class="empty-orn">✗</p><h3>A page got stuck</h3><p>${esc(e.message || e)}</p></div>`;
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
    showLogin(`${me.email} isn't on the guest list. (Add it to the members table.)`);
    return;
  }
  if (isPreview) {
    const bar = document.createElement('div');
    bar.className = 'preview-bar';
    bar.innerHTML = `<span><b>Preview mode</b> — saved in this browser only. Viewing as <b>${esc(me.name)}</b>.</span><button class="btn small ghost">Switch</button>`;
    bar.querySelector('button').onclick = () => db.switchUser();
    $('.masthead').after(bar);
  }
  window.addEventListener('hashchange', route);
  db.subscribe('moments', refreshBadges);
  db.subscribe('notes', refreshBadges);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBadges(); });
  route();
}

boot();

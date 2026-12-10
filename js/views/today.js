import { TOGETHER_SINCE, BIRTHDAY } from '../config.js';
import { esc, parseDay, isoDay, longDate } from '../ui.js';
import { forecastFor, dayRand } from '../forecast.js';
import { deck, confetti } from '../deck.js';
import { todayIST } from '../db.js';

export async function render(el, { db, me, refreshBadges, gift }) {
  const now = new Date();
  const todayIso = isoDay(now);
  const [names, firsts, extra, unread, treasures] = await Promise.all([
    db.list('names', { order: 'created_at', asc: true }),
    db.list('firsts', { order: 'date', asc: true }),
    db.get('records', 'forecast').catch(() => null),
    refreshBadges(),
    db.treasures().catch(() => []),
  ]);

  const start = parseDay(TOGETHER_SINCE);
  const days = Math.floor((parseDay(todayIso) - start) / 86400000) + 1;
  const fc = forecastFor(todayIso, names, extra?.data?.lines || []);
  const md = todayIso.slice(5);
  const otd = firsts.filter(f => f.date.slice(5) === md && f.date < todayIso);
  const word = names.length ? names[Math.floor(dayRand('word' + todayIso)() * names.length)] : null;
  const other = me.name === 'Jo' ? 'Varghese' : 'Jo';
  const found = treasures.filter(t => t.recipient === me.email && t.unlocked && !t.opened_at);

  let upcoming = null;
  if (!otd.length && firsts.length) {
    upcoming = firsts.map(f => {
      let next = parseDay(`${now.getFullYear()}-${f.date.slice(5)}`);
      if (next < parseDay(todayIso)) next = parseDay(`${now.getFullYear() + 1}-${f.date.slice(5)}`);
      return { f, next, inDays: Math.round((next - parseDay(todayIso)) / 86400000) };
    }).sort((a, b) => a.inDays - b.inDays)[0];
  }

  const cards = [];
  if (md === BIRTHDAY) cards.push({ tone: 'wine', confetti: true, html: `
    <div class="card-center"><p class="card-eyebrow">A public holiday in this almanac</p>
    <div style="font-size:64px;margin:18px 0 8px">🎂</div>
    <div class="card-title">Happy birthday, Jo.</div>
    <p class="card-lede" style="margin-top:14px">Today the whole calendar is about you. Forecast: loved, endlessly.</p></div>
    <p class="card-foot" style="text-align:center">swipe →</p>` });
  if (found.length) cards.push({ tone: 'gold', go: '#/treasure', html: `
    <div class="card-center"><p class="card-eyebrow">You found something</p>
    <div class="chest glow" style="margin:22px 0">🎁</div>
    <div class="card-title">${found.length === 1 ? 'A treasure' : found.length + ' treasures'} from ${esc(other)}</div>
    <p class="card-lede" style="margin-top:10px">Tap to open the chest.</p></div>` });
  if (md === TOGETHER_SINCE.slice(5) && todayIso > TOGETHER_SINCE) {
    const y = now.getFullYear() - Number(TOGETHER_SINCE.slice(0, 4));
    cards.push({ tone: 'blush', html: `<div class="card-center"><p class="card-eyebrow">Anniversary</p>
      <div class="card-big" style="color:var(--accent);margin:18px 0 6px">${y}</div>
      <div class="card-title">${y === 1 ? 'year' : 'years'} today.</div>
      <p class="card-lede" style="margin-top:12px">Since the very first hello on ${esc(longDate(start))}.</p></div>` });
  }
  if (unread?.newNotes) cards.push({ tone: 'yellow', go: '#/notes', html: `<div class="card-center">
      <p class="card-eyebrow">On the fridge door</p>
      <div class="card-title" style="font-family:var(--hand);font-size:54px;margin-top:16px">${esc(other)} left you ${unread.newNotes === 1 ? 'a note' : unread.newNotes + ' notes'}</div>
      <p class="card-lede" style="margin-top:12px">Tap to read.</p></div>` });
  if (unread?.newMoments) cards.push({ tone: 'sky', go: '#/moments', html: `<div class="card-center">
      <p class="card-eyebrow">New moments</p><div class="card-big" style="margin:16px 0 4px">${unread.newMoments}</div>
      <div class="card-title" style="font-size:30px">from ${esc(other)}</div><p class="card-lede" style="margin-top:10px">Tap to see.</p></div>` });

  cards.push({ tone: 'cream', html: `<div class="card-center">
      <p class="card-eyebrow" style="color:var(--accent)">Day</p>
      <div class="card-big" style="color:var(--accent);margin:14px 0 8px">${days.toLocaleString()}</div>
      <p class="card-lede">of Jo &amp; Varghese</p>
      <p class="card-eyebrow" style="margin-top:18px">Since ${esc(longDate(start))}</p></div>` });

  cards.push({ tone: 'sky', html: `
      <p class="card-eyebrow">Today's forecast</p>
      <div style="font-size:70px;margin:20px 0 10px">${['☀️', '🌤️', '⛅', '🌈', '🌙', '✨'][Math.floor(dayRand('sky' + todayIso)() * 6)]}</div>
      <p class="card-lede" style="font-size:clamp(22px,6.4vw,30px)">${esc(fc.line)}</p>
      <div class="card-foot" style="display:flex;gap:16px;flex-wrap:wrap;opacity:.85">
        <span>Warmth <b>${fc.temp}°</b></span><span>Mood <b>${esc(fc.mood)}</b></span><span>Hug index <b>${fc.hugs}%</b></span></div>` });

  if (word) cards.push({ tone: 'ink', go: '#/lexicon', html: `
      <p class="card-eyebrow">Name of the day</p>
      <div class="card-center"><div class="card-title" style="font-size:clamp(36px,11vw,58px)">${esc(word.name)}</div>
      <p class="card-lede" style="margin-top:16px;opacity:.85">${esc(word.meaning || '')}</p></div>
      <p class="card-foot">Tap to open the Jo Dictionary</p>` });

  if (otd.length) otd.forEach(f => {
    const y = now.getFullYear() - Number(f.date.slice(0, 4));
    cards.push({ tone: 'gold', html: `<p class="card-eyebrow">On this day · ${y} ${y === 1 ? 'year' : 'years'} ago</p>
      <div class="card-center"><div class="card-title">${esc(f.title)}</div><p class="card-body" style="margin-top:14px">${esc(f.story || '')}</p></div>` });
  });
  else if (upcoming) cards.push({ tone: 'gold', go: '#/firsts', html: `
      <p class="card-eyebrow">Coming up ${upcoming.inDays === 0 ? 'today' : `in ${upcoming.inDays} ${upcoming.inDays === 1 ? 'day' : 'days'}`}</p>
      <div class="card-center"><div class="card-big" style="font-size:96px">${upcoming.next.getDate()}</div>
      <p class="card-eyebrow" style="margin:6px 0 18px">${esc(upcoming.next.toLocaleString('en', { month: 'long' }))}</p>
      <div class="card-title" style="font-size:30px">${esc(upcoming.f.title)}</div>
      <p class="card-body" style="margin-top:10px">${esc(upcoming.f.story || '')}</p></div>` });

  cards.push({ tone: 'wine', go: '#/records', html: `<div class="card-center">
      <p class="card-eyebrow">Our year</p><div class="heart-big" style="font-size:64px;margin:18px 0">♥</div>
      <div class="card-title">In numbers</div><p class="card-lede" style="margin-top:12px">Tap for the records.</p></div>` });

  if (!gift?.pending) cards.push({ tone: 'ink', go: '#/book', html: `<div class="card-center">
      <p class="card-eyebrow">Your birthday book</p><div style="font-size:64px;margin:18px 0">📖</div>
      <div class="card-title">Read the book</div><p class="card-lede" style="margin-top:12px">The Jo Dictionary</p></div>` });

  el.innerHTML = `<div id="d"></div>`;
  // Remember where we were today; start over only after the last card or on a new day.
  const POS = `almanac-today-pos-${todayIST()}`;
  const saved = parseInt(sessionStorage.getItem(POS) || '0', 10);
  const d = deck(el.querySelector('#d'), cards, {
    start: saved > 0 && saved < cards.length ? saved : 0,
    onSwipe: () => { if (d.index >= cards.length) sessionStorage.removeItem(POS); else sessionStorage.setItem(POS, String(d.index)); },
    front: c => c.html,
    tone: c => c.tone,
    stamps: { left: 'NEXT', right: '♥' },
    onTap: c => { if (c.go) { location.hash = c.go; return true; } if (c.confetti) { confetti(); return true; } },
    onShow: c => { if (c.confetti) confetti(); },
    end: () => `<div class="deck-end"><p class="empty-orn">☾</p><h3>That's today.</h3><p>See you tomorrow, with a new forecast.</p><button class="btn small" data-restart>Again</button></div>`,
  });
}

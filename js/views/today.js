import { TOGETHER_SINCE, BIRTHDAY } from '../config.js';
import { esc, parseDay, isoDay, longDate, monthYear } from '../ui.js';
import { forecastFor, dayRand } from '../forecast.js';

export async function render(el, { db, me, refreshBadges }) {
  const now = new Date();
  const todayIso = isoDay(now);
  const [names, firsts, extra, unread] = await Promise.all([
    db.list('names', { order: 'first_used', asc: true }),
    db.list('firsts', { order: 'date', asc: true }),
    db.get('records', 'forecast').catch(() => null),
    refreshBadges(),
  ]);

  const start = parseDay(TOGETHER_SINCE);
  const days = Math.floor((parseDay(todayIso) - start) / 86400000) + 1;
  const fc = forecastFor(todayIso, names, extra?.data?.lines || []);

  // On this day: same month & day in an earlier year.
  const md = todayIso.slice(5);
  const otd = firsts.filter(f => f.date.slice(5) === md && f.date < todayIso);
  // Otherwise, the next anniversary coming up.
  let upcoming = null;
  if (!otd.length && firsts.length) {
    const withNext = firsts.map(f => {
      let next = parseDay(`${now.getFullYear()}-${f.date.slice(5)}`);
      if (next < parseDay(todayIso)) next = parseDay(`${now.getFullYear() + 1}-${f.date.slice(5)}`);
      return { f, next, inDays: Math.round((next - parseDay(todayIso)) / 86400000) };
    }).sort((a, b) => a.inDays - b.inDays);
    upcoming = withNext[0];
  }

  // Word of the day from the Lexicon.
  const word = names.length ? names[Math.floor(dayRand('word' + todayIso)() * names.length)] : null;

  const otherName = me.name === 'Jo' ? 'Varghese' : 'Jo';
  const pings = [];
  if (unread?.newNotes) pings.push(`<a class="ping" href="#/notes"><span class="dot"></span><span><b>${esc(otherName)}</b> left you ${unread.newNotes === 1 ? 'a note' : unread.newNotes + ' notes'} on the board.</span></a>`);
  if (unread?.newMoments) pings.push(`<a class="ping" href="#/moments"><span class="dot"></span><span>${unread.newMoments} new ${unread.newMoments === 1 ? 'moment' : 'moments'} from <b>${esc(otherName)}</b>.</span></a>`);

  const isBirthday = todayIso.slice(5) === BIRTHDAY;
  const anniv = todayIso.slice(5) === TOGETHER_SINCE.slice(5) && todayIso > TOGETHER_SINCE
    ? now.getFullYear() - Number(TOGETHER_SINCE.slice(0, 4)) : 0;

  el.innerHTML = `
    ${isBirthday ? `<section class="card birthday"><p class="eyebrow">A public holiday in this almanac</p>
      <h2>Happy birthday, Jo.</h2><p>Today the whole calendar is about you. Forecast: loved, endlessly.</p></section>` : ''}
    ${anniv ? `<section class="card birthday"><p class="eyebrow">Anniversary</p>
      <h2>${anniv === 1 ? 'One year' : anniv + ' years'} today.</h2><p>Since the very first hello on ${esc(longDate(start))}.</p></section>` : ''}
    ${pings.length ? `<div class="card" style="display:grid;gap:12px;margin-bottom:14px">${pings.join('')}</div>` : ''}

    <section class="card counter">
      <p class="eyebrow">Day</p>
      <div class="num">${days.toLocaleString()}</div>
      <div class="lbl">of Jo &amp; Varghese</div>
      <div class="sub">Since ${esc(longDate(start))}</div>
    </section>

    <div class="grid-2">
      <section class="card forecast">
        <p class="eyebrow">Today's forecast</p>
        <p class="line">${esc(fc.line)}</p>
        <div class="meta">
          <span>Warmth <b>${fc.temp}°</b></span>
          <span>Mood <b>${esc(fc.mood)}</b></span>
          <span>Hug index <b>${fc.hugs}%</b></span>
        </div>
      </section>

      <section class="card word-of-day">
        <p class="eyebrow">Name of the day</p>
        ${word ? `
          <div class="w">${esc(word.name)}</div>
          ${word.pronounce ? `<div class="p">/${esc(word.pronounce)}/</div>` : ''}
          <p class="m">${esc(word.meaning || word.origin || '')}</p>
          <a href="#/lexicon" style="font-size:14px">Open the Jo Dictionary →</a>
        ` : `<p class="m" style="font-style:italic;color:var(--ink-3)">The dictionary is empty. Add the first name →</p><a class="btn small" href="#/lexicon">Open the Jo Dictionary</a>`}
      </section>
    </div>

    <section class="card" style="margin-top:14px">
      <p class="eyebrow">On this day</p>
      ${otd.length ? otd.map(f => {
        const y = now.getFullYear() - Number(f.date.slice(0, 4));
        return `<div class="otd-item"><div class="otd-years">${y}<small>${y === 1 ? 'year' : 'years'} ago</small></div>
          <div><h4>${esc(f.title)}</h4><p>${esc(f.story || '')}</p></div></div>`;
      }).join('') : upcoming ? `
        <p style="margin:8px 0 0;color:var(--ink-2)">Nothing happened on this date… yet. Coming up${upcoming.inDays === 0 ? ' today' : ` in <b>${upcoming.inDays}</b> ${upcoming.inDays === 1 ? 'day' : 'days'}`}:</p>
        <div class="otd-item"><div class="otd-years">${upcoming.next.getDate()}<small>${esc(monthYear(upcoming.next).slice(0, 3))}</small></div>
          <div><h4>${esc(upcoming.f.title)}</h4><p>${esc(upcoming.f.story || '')}</p></div></div>
      ` : `<p style="margin:8px 0 0;color:var(--ink-3);font-style:italic">Add your firsts and this page will remind you of them every year.</p>`}
    </section>

    <p class="orn">✦ ✦ ✦</p>
  `;
}

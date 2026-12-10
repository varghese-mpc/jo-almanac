import { esc, $, sheet, toast, parseDay, longDate, shortDay, empty } from '../ui.js';
import { parseChat } from '../whatsapp.js';
import { deck } from '../deck.js';

const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const fmt = n => Number(n || 0).toLocaleString();
const ld = s => (s ? longDate(parseDay(s)) : '—');

async function readChatFile(file) {
  if (/\.zip$/i.test(file.name)) {
    const { default: JSZip } = await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');
    const zip = await JSZip.loadAsync(file);
    const txt = Object.values(zip.files).find(f => /\.txt$/i.test(f.name));
    if (!txt) throw new Error('No chat .txt inside that zip');
    return txt.async('string');
  }
  return file.text();
}

// Each stat becomes a "year in review" card.
function cards(S) {
  const A = S.alias || {};
  const jo = Object.keys(A).find(k => A[k] === 'Jo') || S.people[0];
  const vg = Object.keys(A).find(k => A[k] === 'Varghese') || S.people[1];
  const nm = p => A[p] || p;
  const sum = o => (o[jo] || 0) + (o[vg] || 0);
  const pct = (a, b) => Math.round((100 * (a || 0)) / ((a || 0) + (b || 0) || 1));
  const maxH = Math.max(...S.hours);
  const peakHour = S.hours.indexOf(maxH);
  const hourLbl = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
  const months = [];
  for (let d = new Date(S.firstDate.slice(0, 7) + '-01T00:00:00'); d <= new Date(S.lastDate + 'T00:00:00'); d.setMonth(d.getMonth() + 1)) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push([k, S.months[k] || 0]);
  }
  const maxM = Math.max(...months.map(m => m[1]));
  const bars = (vals, max, hi) => `<div class="bars" style="height:120px">${vals.map((v, i) => `<div class="${i === hi ? 'hi' : ''}" style="height:${(100 * v) / (max || 1)}%"></div>`).join('')}</div>`;
  const big = (eyebrow, num, line, tone, extra = '') => ({ tone, html: `<p class="card-eyebrow">${eyebrow}</p>
    <div class="card-center"><div class="card-big">${num}</div><p class="card-lede" style="margin-top:14px">${line}</p>${extra}</div>` });
  const first = (o, label) => nm((o[jo] || 0) >= (o[vg] || 0) ? jo : vg);

  const out = [
    { tone: 'ink', html: `<div class="card-center"><p class="card-eyebrow">The Almanac presents</p>
      <div class="card-title" style="margin:18px 0 12px">Our year<br>in numbers</div>
      <p class="card-lede">${esc(ld(S.firstDate))} — ${esc(ld(S.lastDate))}</p></div><p class="card-foot">swipe →</p>` },
    big('Messages', fmt(S.total), 'sent between the two of you.', 'wine'),
    { tone: 'cream', html: `<p class="card-eyebrow">Who talks more?</p>
      <div class="card-center">
        <div style="display:flex;justify-content:space-between;align-items:end"><div><div class="card-big" style="font-size:72px;color:var(--accent)">${pct(S.by[jo], S.by[vg])}%</div><b>${esc(nm(jo))}</b></div>
        <div style="text-align:right"><div class="card-big" style="font-size:72px;color:var(--sage)">${pct(S.by[vg], S.by[jo])}%</div><b>${esc(nm(vg))}</b></div></div>
        <div class="split" style="height:16px;margin-top:18px"><span style="flex:${S.by[jo] || 0}"></span><span style="flex:${S.by[vg] || 0}"></span></div>
        <p class="card-body" style="margin-top:14px;opacity:.8">${fmt(S.by[jo])} vs ${fmt(S.by[vg])}. Close enough to call it love.</p></div>` },
    big('The streak', fmt(S.streak.len), `days in a row without missing a day.<br><small style="opacity:.75">${esc(shortDay(parseDay(S.streak.from)))} – ${esc(ld(S.streak.to))}</small>`, 'gold'),
    big('Talked on', fmt(S.activeDays), `of ${fmt(S.spanDays)} days.`, 'sage'),
    { tone: 'sky', html: `<p class="card-eyebrow">Your hour</p><div class="card-center"><div class="card-big">${hourLbl(peakHour)}</div>
      <p class="card-lede" style="margin:10px 0 18px">is when you talk the most.</p>${bars(S.hours, maxH, peakHour)}
      <div class="bars-axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div></div>` },
    { tone: 'blush', html: `<p class="card-eyebrow">Month by month</p><div class="card-center">
      ${bars(months.map(m => m[1]), maxM, months.findIndex(m => m[1] === maxM))}
      <div class="bars-axis"><span>${esc(months[0]?.[0] || '')}</span><span>${esc(months.at(-1)?.[0] || '')}</span></div>
      <p class="card-lede" style="margin-top:16px">The busiest was ${esc(new Date(months.find(m => m[1] === maxM)[0] + '-01T00:00').toLocaleString('en', { month: 'long', year: 'numeric' }))}.</p></div>` },
    big('The busiest day', fmt(S.busiest[0]?.[1]), `messages on ${esc(ld(S.busiest[0]?.[0]))}.`, 'wine'),
    big('“I love you”', fmt(sum(S.love)), `times, in writing.${S.firstLove ? `<br><small style="opacity:.75">The first: ${esc(ld(S.firstLove.date))}</small>` : ''}`, 'blush'),
    big('Night owl', esc(first(S.late)), `${fmt(Math.max(S.late[jo] || 0, S.late[vg] || 0))} messages after midnight.`, 'ink'),
    big('Texts first', esc(first(S.firstOfDay)), `on ${fmt(Math.max(S.firstOfDay[jo] || 0, S.firstOfDay[vg] || 0))} days.`, 'gold'),
    big('Reply speed', `${fmt(S.avgReply[jo])}<small style="font-size:.4em"> / </small>${fmt(S.avgReply[vg])}`, `average minutes to reply (${esc(nm(jo))} / ${esc(nm(vg))}).`, 'sky'),
    big('Chattiest day', esc(WD[S.weekdays.indexOf(Math.max(...S.weekdays))]), 'of the week.', 'sage'),
    big('Shared', fmt(sum(S.media)), 'photos, voice notes and stickers.', 'cream'),
    { tone: 'cream', html: `<p class="card-eyebrow">Your emoji</p><div class="card-center">
      <div style="font-size:84px;line-height:1">${esc(S.topEmojis[0]?.[0] || '♥')}</div>
      <p class="card-lede" style="margin:12px 0 18px">${fmt(S.topEmojis[0]?.[1])} times. Then:</p>
      <div class="emoji-row" style="font-size:30px">${S.topEmojis.slice(1, 9).map(e => esc(e[0])).join('')}</div>
      <p class="card-body" style="margin-top:16px;opacity:.8">${esc(nm(jo))}: ${(S.topEmojisBy[jo] || []).slice(0, 3).map(e => esc(e[0])).join(' ')} · ${esc(nm(vg))}: ${(S.topEmojisBy[vg] || []).slice(0, 3).map(e => esc(e[0])).join(' ')}</p></div>` },
  ];
  const nick = Object.entries(S.nick || {}).map(([n, by]) => [n, Object.values(by).reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (nick.length) out.push({ tone: 'ink', html: `<p class="card-eyebrow">Most-said names</p><div class="card-center">
    <div class="card-title" style="font-size:44px">${esc(nick[0][0])}</div><p class="card-lede" style="margin:8px 0 16px">${fmt(nick[0][1])} times.</p>
    <ol class="rank">${nick.slice(1).map(([n, c]) => `<li><span>${esc(n)}</span><span>${fmt(c)}×</span></li>`).join('')}</ol></div>` });
  out.push({ tone: 'wine', html: `<div class="card-center"><p class="card-eyebrow">And the biggest number</p>
    <div class="card-big" style="margin:16px 0">∞</div><p class="card-lede">Everything we haven't said yet.</p></div>` });
  return out;
}

export async function render(el, ctx) {
  const { db } = ctx;
  const rec = await db.get('records', 'whatsapp').catch(() => null);
  const S = rec?.data;
  const importBtn = `<label class="btn small ${S ? 'ghost' : ''}" style="cursor:pointer">${S ? 'Re-import' : 'Import chat'}<input type="file" id="chat" accept=".txt,.zip" hidden></label>`;

  el.innerHTML = `
    <div class="sec-head"><div><p class="eyebrow">Records &amp; statistics</p><h2>Our year</h2></div>${importBtn}</div>
    <div id="d">${S ? '' : empty('No records yet', 'On WhatsApp: open the chat → ⋮ → More → Export chat → Without media. Then import the file here.') +
      '<p class="privacy-note" style="text-align:center">The chat is read on this device only. Just the totals are saved.</p>'}</div>`;

  if (S) deck($('#d', el), cards(S), {
    front: c => c.html, tone: c => c.tone,
    stamps: { left: 'NEXT', right: '♥' },
    end: () => `<div class="deck-end"><p class="empty-orn heart-big">♥</p><h3>That's the year.</h3><p>Here's to the next one.</p><button class="btn small" data-restart>Watch again</button></div>`,
  });

  $('#chat', el).onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast('Reading the chat…');
      const text = await readChatFile(file);
      const names = (await db.list('names')).map(n => n.name.replace(/\s*\(.*\)$/, ''));
      const data = parseChat(text, { nicknames: names });
      const [a, b] = data.people;
      const fd = await sheet('Who is who?', `
        <p style="color:var(--ink-2)">Found ${fmt(data.total)} messages between two people. Which one is Jo?</p>
        <label class="f"><input type="radio" name="jo" value="0" checked> ${esc(a)}</label>
        <label class="f"><input type="radio" name="jo" value="1"> ${esc(b || '—')}</label>`, { submit: 'Save records' });
      if (!fd) return;
      const joIs = fd.get('jo') === '0' ? a : b;
      data.alias = { [joIs]: 'Jo', [joIs === a ? b : a]: 'Varghese' };
      await db.upsert('records', { id: 'whatsapp', data });
      toast('Records updated');
      render(el, ctx);
    } catch (err) { console.error(err); toast(err.message); }
  };
}

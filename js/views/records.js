import { esc, $, sheet, toast, parseDay, longDate, shortDay, empty } from '../ui.js';
import { parseChat } from '../whatsapp.js';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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

export async function render(el, ctx) {
  const { db } = ctx;
  const rec = await db.get('records', 'whatsapp').catch(() => null);
  const S = rec?.data;

  const importBtn = `<label class="btn small" style="cursor:pointer">${S ? 'Re-import' : 'Import chat'}<input type="file" id="chat" accept=".txt,.zip" hidden></label>`;

  if (!S) {
    el.innerHTML = `
      <div class="sec-head"><div><p class="eyebrow">Part V</p><h2>Records &amp; Statistics</h2><p>The numbers behind the two of you.</p></div></div>
      ${empty('No records yet', 'On WhatsApp: open your chat → ⋮ → More → Export chat → Without media. Then import the file here.', importBtn)}
      <p class="privacy-note" style="text-align:center">The chat is read on this device only. Just the totals are saved.</p>`;
  } else {
    const A = S.alias || {};
    const [p1, p2] = S.people;
    const nm = p => A[p] || p;
    const jo = Object.keys(A).find(k => A[k] === 'Jo') || p1;
    const vg = Object.keys(A).find(k => A[k] === 'Varghese') || p2;
    const pct = (a, b) => Math.round((100 * (a || 0)) / ((a || 0) + (b || 0) || 1));
    const maxH = Math.max(...S.hours), maxW = Math.max(...S.weekdays);
    const peakHour = S.hours.indexOf(maxH);
    const hourLbl = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
    const months = [];
    for (let d = new Date(S.firstDate.slice(0, 7) + '-01T00:00:00'); d <= new Date(S.lastDate + 'T00:00:00'); d.setMonth(d.getMonth() + 1)) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push([k, S.months[k] || 0]);
    }
    const maxM = Math.max(...months.map(m => m[1]));
    const nickRows = Object.entries(S.nick || {}).map(([n, by]) => [n, Object.values(by).reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const loveTot = (S.love[jo] || 0) + (S.love[vg] || 0);

    el.innerHTML = `
      <div class="sec-head">
        <div><p class="eyebrow">Part V</p><h2>Records &amp; Statistics</h2><p>From ${esc(ld(S.firstDate))} to ${esc(ld(S.lastDate))}.</p></div>
        ${importBtn}
      </div>

      <div class="stat-grid">
        <div class="stat"><div class="v">${fmt(S.total)}</div><div class="k">messages sent</div></div>
        <div class="stat"><div class="v">${fmt(S.activeDays)}</div><div class="k">days you talked, out of ${fmt(S.spanDays)}</div></div>
        <div class="stat"><div class="v">${fmt(S.streak.len)}</div><div class="k">day streak, longest<br>${esc(shortDay(parseDay(S.streak.from)))} – ${esc(ld(S.streak.to))}</div></div>
        <div class="stat"><div class="v">${fmt(loveTot)}</div><div class="k">“I love you”s and counting</div></div>
        <div class="stat"><div class="v">${fmt((S.media[jo] || 0) + (S.media[vg] || 0))}</div><div class="k">photos, voice notes &amp; stickers</div></div>
        <div class="stat"><div class="v">${hourLbl(peakHour)}</div><div class="k">your favourite hour to talk</div></div>

        <div class="stat wide">
          <div class="k" style="margin:0">Who talks more?</div>
          <div class="split"><span style="flex:${S.by[jo] || 0}"></span><span style="flex:${S.by[vg] || 0}"></span></div>
          <div class="split-legend"><span><b>${esc(nm(jo))}</b> ${pct(S.by[jo], S.by[vg])}% · ${fmt(S.by[jo])}</span><span>${fmt(S.by[vg])} · ${pct(S.by[vg], S.by[jo])}% <b>${esc(nm(vg))}</b></span></div>
        </div>

        <div class="stat wide">
          <div class="k" style="margin:0">Around the clock</div>
          <div class="bars">${S.hours.map((h, i) => `<div class="${i === peakHour ? 'hi' : ''}" style="height:${(100 * h) / maxH}%" title="${hourLbl(i)}: ${h}"></div>`).join('')}</div>
          <div class="bars-axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
        </div>

        <div class="stat wide">
          <div class="k" style="margin:0">Month by month</div>
          <div class="bars">${months.map(([m, n]) => `<div class="${n === maxM ? 'hi' : ''}" style="height:${(100 * n) / maxM}%" title="${m}: ${n}"></div>`).join('')}</div>
          <div class="bars-axis"><span>${esc(months[0]?.[0] || '')}</span><span>${esc(months.at(-1)?.[0] || '')}</span></div>
        </div>

        <div class="stat"><div class="v">${esc(WD[S.weekdays.indexOf(maxW)])}</div><div class="k">chattiest day of the week</div></div>
        <div class="stat"><div class="v">${fmt(S.busiest[0]?.[1])}</div><div class="k">messages on your busiest day, ${esc(ld(S.busiest[0]?.[0]))}</div></div>
        <div class="stat"><div class="v">${esc(nm((S.firstOfDay[jo] || 0) >= (S.firstOfDay[vg] || 0) ? jo : vg))}</div><div class="k">usually texts first (${fmt(Math.max(S.firstOfDay[jo] || 0, S.firstOfDay[vg] || 0))} days)</div></div>
        <div class="stat"><div class="v">${esc(nm((S.late[jo] || 0) >= (S.late[vg] || 0) ? jo : vg))}</div><div class="k">the night owl — ${fmt(Math.max(S.late[jo] || 0, S.late[vg] || 0))} messages after midnight</div></div>
        <div class="stat"><div class="v">${fmt(S.avgReply[jo])}<small style="font-size:14px"> / </small>${fmt(S.avgReply[vg])}</div><div class="k">avg minutes to reply (${esc(nm(jo))} / ${esc(nm(vg))})</div></div>
        <div class="stat"><div class="v">${fmt((S.morning[jo] || 0) + (S.morning[vg] || 0))}</div><div class="k">good mornings · ${fmt((S.night[jo] || 0) + (S.night[vg] || 0))} good nights</div></div>
        ${S.firstLove ? `<div class="stat wide"><div class="k" style="margin:0">First “I love you” in writing</div><div class="v" style="font-size:22px;margin-top:6px">${esc(ld(S.firstLove.date))}, by ${esc(nm(S.firstLove.by))}</div></div>` : ''}

        <div class="stat wide">
          <div class="k" style="margin:0">Most-used emoji</div>
          <div class="emoji-row">${S.topEmojis.slice(0, 10).map(e => `<span title="${e[1]}">${esc(e[0])}</span>`).join('')}</div>
          <div class="split-legend" style="margin-top:10px">
            <span>${esc(nm(jo))}: ${(S.topEmojisBy[jo] || []).slice(0, 3).map(e => esc(e[0])).join(' ')}</span>
            <span>${esc(nm(vg))}: ${(S.topEmojisBy[vg] || []).slice(0, 3).map(e => esc(e[0])).join(' ')}</span>
          </div>
        </div>

        ${nickRows.length ? `<div class="stat wide"><div class="k" style="margin:0">Most-used names (from the Lexicon)</div>
          <ol class="rank">${nickRows.map(([n, c]) => `<li><span>${esc(n)}</span><span>${fmt(c)}×</span></li>`).join('')}</ol></div>` : ''}
      </div>
      <p class="privacy-note" style="margin-top:16px">Imported ${esc(ld(S.importedAt.slice(0, 10)))}. The chat itself never leaves the device; only these totals are saved.</p>
    `;
  }

  $('#chat', el).onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast('Reading the chat…');
      const text = await readChatFile(file);
      const names = (await db.list('names')).map(n => n.name);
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

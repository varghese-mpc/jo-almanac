// Parses a WhatsApp "Export chat" .txt entirely in the browser and returns
// aggregate statistics only. The raw messages are never uploaded anywhere.
//
// Handles Android  "10/12/25, 16:33 - Name: text"
// and iOS          "[10/12/25, 4:33:05 PM] Name: text"

const LINE = /^‎?\[?(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]?\s*(?:-\s*)?(.*)$/;

function detectDayFirst(lines) {
  let dayFirst = 0, monthFirst = 0;
  for (const l of lines) {
    const m = LINE.exec(l);
    if (!m) continue;
    if (+m[1] > 12) dayFirst++;
    if (+m[2] > 12) monthFirst++;
  }
  return dayFirst >= monthFirst; // default to D/M (India, UK…)
}

const pad = n => String(n).padStart(2, '0');
const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/gu;
const LOVE = /\b(i\s*love\s*(?:you|u)|love\s*(?:you|u|uu+|youu+)|luv\s*(?:u|you)|ily|ilysm)\b/i;
const MORNING = /\b(good\s*morning|gm|g'?mrng|morningg*)\b/i;
const NIGHT = /\b(good\s*night|gn|gnight|nighty?\s*night)\b/i;

export function parseChat(text, { nicknames = [] } = {}) {
  const lines = text.replace(/\r/g, '').split('\n');
  const dayFirst = detectDayFirst(lines.slice(0, 2000));
  const msgs = [];

  for (const raw of lines) {
    const m = LINE.exec(raw);
    if (m) {
      let [, a, b, y, hh, mm, , ampm, rest] = m;
      const day = dayFirst ? +a : +b, month = dayFirst ? +b : +a;
      let year = +y; if (year < 100) year += 2000;
      let h = +hh;
      if (ampm) { const pm = /p/i.test(ampm); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
      const ci = rest.indexOf(': ');
      if (ci === -1) { msgs.push({ system: true, text: rest, date: `${year}-${pad(month)}-${pad(day)}`, h, min: +mm }); continue; }
      msgs.push({ who: rest.slice(0, ci).replace(/^‎/, '').trim(), text: rest.slice(ci + 2), date: `${year}-${pad(month)}-${pad(day)}`, h, min: +mm });
    } else if (msgs.length && raw) {
      msgs[msgs.length - 1].text += '\n' + raw;
    }
  }

  const people = msgs.filter(m => !m.system);
  if (!people.length) throw new Error("Couldn't read any messages. Is this a WhatsApp chat export (.txt)?");

  const S = {
    people: [], firstDate: people[0].date, lastDate: people[people.length - 1].date,
    total: 0, by: {}, media: {}, words: {}, love: {}, morning: {}, night: {}, late: {}, firstOfDay: {},
    hours: Array(24).fill(0), weekdays: Array(7).fill(0), months: {}, days: {},
    emojis: {}, emojisBy: {}, nick: {}, replyMins: {}, replyN: {}, calls: 0, deleted: 0,
    firstLove: null, longestMsg: { len: 0 },
  };
  const inc = (o, k, n = 1) => (o[k] = (o[k] || 0) + n);
  const nickRes = nicknames.filter(Boolean).map(n => ({ n, re: new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'giu') }));

  let prev = null;
  for (const m of msgs) {
    if (m.system) { if (/call/i.test(m.text)) S.calls++; continue; }
    const t = m.text;
    if (/^Waiting for this message/i.test(t)) continue; // WhatsApp decryption glitch, not a real message
    S.total++;
    inc(S.by, m.who);
    if (/<Media omitted>|image omitted|video omitted|sticker omitted|GIF omitted|audio omitted/i.test(t)) { inc(S.media, m.who); }
    else if (/^This message was deleted|^You deleted this message/.test(t)) S.deleted++;
    else {
      inc(S.words, m.who, t.split(/\s+/).filter(Boolean).length);
      if (t.length > S.longestMsg.len) S.longestMsg = { len: t.length, by: m.who, date: m.date };
      if (/(voice|video) call/i.test(t) && t.length < 40) S.calls++;
      if (LOVE.test(t)) { inc(S.love, m.who); if (!S.firstLove) S.firstLove = { by: m.who, date: m.date }; }
      if (MORNING.test(t)) inc(S.morning, m.who);
      if (NIGHT.test(t)) inc(S.night, m.who);
      for (const e of t.match(EMOJI) || []) {
        inc(S.emojis, e);
        (S.emojisBy[m.who] ||= {})[e] = (S.emojisBy[m.who][e] || 0) + 1;
      }
      for (const { n, re } of nickRes) { const c = (t.match(re) || []).length; if (c) (S.nick[n] ||= {})[m.who] = (S.nick[n][m.who] || 0) + c; }
    }
    S.hours[m.h]++;
    const d = new Date(m.date + 'T00:00:00');
    S.weekdays[d.getDay()]++;
    inc(S.months, m.date.slice(0, 7));
    if (!S.days[m.date]) inc(S.firstOfDay, m.who);
    inc(S.days, m.date);
    if (m.h < 5) inc(S.late, m.who);

    // Reply time: first message after the other person spoke, within 6h.
    const ts = d.getTime() + (m.h * 60 + m.min) * 60000;
    if (prev && prev.who !== m.who) {
      const gap = (ts - prev.ts) / 60000;
      if (gap >= 0 && gap < 360) { inc(S.replyMins, m.who, gap); inc(S.replyN, m.who); }
    }
    prev = { who: m.who, ts };
  }

  // Longest streak of consecutive days.
  const dayList = Object.keys(S.days).sort();
  let best = { len: 0 }, run = 1, runStart = dayList[0];
  for (let i = 1; i <= dayList.length; i++) {
    const cont = i < dayList.length && (new Date(dayList[i]) - new Date(dayList[i - 1])) === 86400000;
    if (cont) run++;
    else {
      if (run > best.len) best = { len: run, from: runStart, to: dayList[i - 1] };
      run = 1; runStart = dayList[i];
    }
  }
  const busiest = Object.entries(S.days).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);

  S.people = Object.keys(S.by).sort((a, b) => S.by[b] - S.by[a]).slice(0, 2);
  return {
    importedAt: new Date().toISOString(),
    people: S.people,
    firstDate: S.firstDate, lastDate: S.lastDate,
    total: S.total, by: S.by, media: S.media, words: S.words, deleted: S.deleted, calls: S.calls,
    activeDays: dayList.length,
    spanDays: Math.round((new Date(S.lastDate) - new Date(S.firstDate)) / 86400000) + 1,
    streak: best,
    busiest,
    hours: S.hours, weekdays: S.weekdays, months: S.months,
    firstOfDay: S.firstOfDay, late: S.late,
    love: S.love, firstLove: S.firstLove, morning: S.morning, night: S.night,
    topEmojis: top(S.emojis, 12),
    topEmojisBy: Object.fromEntries(Object.entries(S.emojisBy).map(([k, v]) => [k, top(v, 5)])),
    nick: S.nick,
    avgReply: Object.fromEntries(Object.keys(S.replyN).map(k => [k, Math.round(S.replyMins[k] / S.replyN[k])])),
    longestMsg: S.longestMsg,
  };
}

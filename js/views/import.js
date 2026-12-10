// Hidden page (#/import) for bulk-loading prepared JSON into the almanac.
import { $, toast } from '../ui.js';

const NAME_KEYS = ['name', 'pronounce', 'first_used', 'origin', 'meaning', 'example', 'status'];
const FIRST_KEYS = ['date', 'title', 'story'];
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]));

export async function render(el, { db }) {
  el.innerHTML = `
    <div class="sec-head"><div><p class="eyebrow">Back office</p><h2>Bulk import</h2><p>Paste a JSON array and load it in.</p></div></div>
    <div class="card">
      <label class="f">What is it?
        <select id="kind">
          <option value="names">Lexicon entries (names)</option>
          <option value="firsts">Firsts / milestones</option>
          <option value="forecast">Forecast lines (array of strings)</option>
        </select>
      </label>
      <label class="f">JSON<textarea id="json" style="min-height:240px;font:13px/1.4 ui-monospace,monospace"></textarea></label>
      <div class="sheet-actions"><button class="btn" id="go">Import</button></div>
      <p class="privacy-note">Names need: name, first_used, origin, meaning… Firsts need: date, title, story. Duplicates (same name / same title+date) are skipped.</p>
    </div>
    <div class="card" style="margin-top:14px">
      <h3>The book (page images)</h3>
      <label class="f">Page images (JPEG, in order)<input type="file" id="bookfiles" multiple accept="image/*"></label>
      <div class="sheet-actions"><button class="btn" id="bookgo">Upload the book</button></div>
      <p class="privacy-note">Pages are sorted by file name and stored privately.</p>
    </div>`;

  $('#bookgo', el).onclick = async () => {
    const files = [...$('#bookfiles', el).files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!files.length) return toast('Pick the page images first');
    try {
      const pages = [];
      for (let i = 0; i < files.length; i++) {
        toast(`Uploading ${i + 1}/${files.length}…`);
        pages.push(await db.uploadBookPage(files[i], files[i].name));
      }
      await db.upsert('records', { id: 'book', data: { title: 'The Jo Dictionary', subtitle: 'A 11:11 Publication', pages } });
      toast(`Book placed on the shelf (${pages.length} pages)`);
    } catch (e) { toast(e.message); }
  };

  $('#go', el).onclick = async () => {
    let rows;
    try { rows = JSON.parse($('#json', el).value); } catch { return toast('That JSON does not parse'); }
    if (!Array.isArray(rows)) return toast('Expected an array […]');
    const kind = $('#kind', el).value;
    try {
      let n = 0;
      if (kind === 'forecast') {
        await db.upsert('records', { id: 'forecast', data: { lines: rows.filter(x => typeof x === 'string') } });
        n = rows.length;
      } else if (kind === 'names') {
        const have = new Set((await db.list('names')).map(x => x.name.toLowerCase()));
        for (const r of rows) {
          if (!r.name || have.has(r.name.toLowerCase())) continue;
          await db.insert('names', pick(r, NAME_KEYS)); n++;
        }
      } else {
        const have = new Set((await db.list('firsts')).map(x => x.date + x.title));
        for (const r of rows) {
          if (!r.date || !r.title || have.has(r.date + r.title)) continue;
          await db.insert('firsts', { ...pick(r, FIRST_KEYS), photos: [] }); n++;
        }
      }
      toast(`Imported ${n}`);
    } catch (e) { toast(e.message); }
  };
}

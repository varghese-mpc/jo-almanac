// Data layer. Uses Supabase when configured, otherwise a local
// preview store in localStorage so the app can be tried right away.
import { SUPABASE_URL, SUPABASE_ANON_KEY, PEOPLE } from './config.js';

export const isPreview = !SUPABASE_URL || !SUPABASE_ANON_KEY;

// Treasures unlock by the calendar in India.
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const withState = t => ({ ...t, unlocked: t.unlock_on <= todayIST() });

// ---------------- image helper ----------------
// Shrinks photos before upload so the free storage lasts for years.
export async function compressImage(file, max = 1600, quality = 0.82) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', quality));
}

// ---------------- Supabase backend ----------------
async function supabaseBackend() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const urlCache = new Map();
  let members = [];

  const api = {
    async session() {
      const { data } = await sb.auth.getSession();
      return data.session;
    },
    async signIn(email, password) {
      if (password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password' : error.message);
        return 'in';
      }
      const { error } = await sb.auth.signInWithOtp({
        email,
        // Always land on the real site, even if the link was requested from a local preview.
        options: { emailRedirectTo: 'https://varghese-mpc.github.io/jo-almanac/' },
      });
      if (error) throw error;
    },
    async signOut() { await sb.auth.signOut(); location.reload(); },
    async me() {
      const s = await api.session();
      if (!s) return null;
      const { data } = await sb.from('members').select('*');
      members = data || [];
      const email = s.user.email;
      const m = members.find(x => x.email === email);
      if (!m) return { email, name: null, notMember: true };
      return { email, name: m.name };
    },
    async claimInvite(code) {
      const { data, error } = await sb.rpc('claim_invite', { c: code });
      if (error) throw error;
      return data || null;
    },
    nameOf(email) { return members.find(m => m.email === email)?.name || 'Someone'; },
    async list(table, { order = 'created_at', asc = false } = {}) {
      const { data, error } = await sb.from(table).select('*').order(order, { ascending: asc });
      if (error) throw error;
      return data;
    },
    async get(table, id) {
      const { data } = await sb.from(table).select('*').eq('id', id).maybeSingle();
      return data;
    },
    async insert(table, row) {
      const { data, error } = await sb.from(table).insert(row).select().single();
      if (error) throw error;
      return data;
    },
    async upsert(table, row) {
      const { error } = await sb.from(table).upsert(row);
      if (error) throw error;
    },
    async update(table, id, patch) {
      const { error } = await sb.from(table).update(patch).eq('id', id);
      if (error) throw error;
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq('id', id);
      if (error) throw error;
    },
    async uploadPhoto(file) {
      const blob = await compressImage(file);
      const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      return path;
    },
    async photoUrl(path) {
      if (!path) return '';
      if (urlCache.has(path)) return urlCache.get(path);
      const { data } = await sb.storage.from('photos').createSignedUrl(path, 60 * 60 * 24);
      urlCache.set(path, data?.signedUrl || '');
      return data?.signedUrl || '';
    },
    async removePhoto(path) { if (path) await sb.storage.from('photos').remove([path]); },
    async uploadBookPage(file, name) {
      const { error } = await sb.storage.from('book').upload(name, file, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
      return name;
    },
    async bookUrl(path) {
      if (!path) return '';
      const k = 'book:' + path;
      if (urlCache.has(k)) return urlCache.get(k);
      const { data } = await sb.storage.from('book').createSignedUrl(path, 60 * 60 * 24);
      urlCache.set(k, data?.signedUrl || '');
      return data?.signedUrl || '';
    },
    async otherMember() {
      const s = await api.session();
      return members.find(m => m.email !== s?.user?.email) || null;
    },
    async treasures() {
      const [{ data: ts, error }, { data: cs }] = await Promise.all([
        sb.from('treasures').select('*').order('unlock_on', { ascending: true }),
        sb.from('treasure_contents').select('*'),
      ]);
      if (error) throw error;
      const byId = Object.fromEntries((cs || []).map(c => [c.id, c]));
      return (ts || []).map(t => withState({ ...t, content: byId[t.id] || null }));
    },
    async plantTreasure({ recipient, kind, unlock_on, title, hint, body, link, file }) {
      const { data: t, error } = await sb.from('treasures').insert({ recipient, kind, unlock_on, title, hint }).select().single();
      if (error) throw error;
      let photo = null;
      if (file) {
        const blob = await compressImage(file);
        photo = `${t.id}/${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from('treasures').upload(photo, blob, { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
      }
      const { error: e2 } = await sb.from('treasure_contents').insert({ id: t.id, body, link, photo });
      if (e2) throw e2;
    },
    async openTreasure(id) { await sb.rpc('open_treasure', { tid: id }); },
    async hiddenCount() { const { data } = await sb.rpc('hidden_treasure_count'); return data || 0; },
    async removeTreasure(t) {
      if (t.content?.photo) await sb.storage.from('treasures').remove([t.content.photo]);
      await sb.from('treasures').delete().eq('id', t.id);
    },
    async treasurePhotoUrl(path) {
      if (!path) return '';
      const { data } = await sb.storage.from('treasures').createSignedUrl(path, 3600);
      return data?.signedUrl || '';
    },
    async savePushSub(sub) {
      const j = sub.toJSON();
      const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 200) });
      if (error) throw error;
    },
    async deletePushSub(endpoint) { await sb.from('push_subs').delete().eq('endpoint', endpoint); },
    subscribe(table, cb) {
      const ch = sb.channel(`rt-${table}-${crypto.randomUUID()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, cb)
        .subscribe();
      return () => sb.removeChannel(ch);
    },
  };
  return api;
}

// ---------------- Preview backend (this browser only) ----------------
function previewBackend() {
  const KEY = 'almanac-preview-';
  const read = t => JSON.parse(localStorage.getItem(KEY + t) || '[]');
  const write = (t, rows) => localStorage.setItem(KEY + t, JSON.stringify(rows));
  const listeners = {};
  const fire = t => (listeners[t] || []).forEach(cb => cb());
  const meEmail = () => localStorage.getItem(KEY + 'me') || 'b@preview';

  const api = {
    async savePushSub() {},
    async deletePushSub() {},
    async session() { return { preview: true }; },
    async signIn() {},
    async signOut() {},
    async claimInvite() { return 'Jo'; },
    async me() {
      const email = meEmail();
      return { email, name: api.nameOf(email) };
    },
    switchUser() {
      localStorage.setItem(KEY + 'me', meEmail() === 'a@preview' ? 'b@preview' : 'a@preview');
      location.reload();
    },
    nameOf(email) { return email === 'a@preview' ? PEOPLE.a : email === 'b@preview' ? PEOPLE.b : 'Someone'; },
    async list(table, { order = 'created_at', asc = false } = {}) {
      return read(table).sort((x, y) => {
        const a = x[order] ?? '', b = y[order] ?? '';
        return (a < b ? -1 : a > b ? 1 : 0) * (asc ? 1 : -1);
      });
    },
    async get(table, id) { return read(table).find(r => r.id === id) || null; },
    async insert(table, row) {
      const full = { id: crypto.randomUUID(), created_at: new Date().toISOString(), author: meEmail(), created_by: meEmail(), ...row };
      write(table, [...read(table), full]);
      fire(table);
      return full;
    },
    async upsert(table, row) {
      const key = r => r.id ?? (r.suitor_id + "|" + r.user_id);
      const rows = read(table).filter(r => key(r) !== key(row));
      write(table, [...rows, { ...row, updated_at: new Date().toISOString() }]);
    },
    async update(table, id, patch) {
      write(table, read(table).map(r => (r.id === id ? { ...r, ...patch } : r)));
      fire(table);
    },
    async remove(table, id) { write(table, read(table).filter(r => r.id !== id)); fire(table); },
    async uploadPhoto(file) {
      const blob = await compressImage(file, 900, 0.7);
      return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
    },
    async photoUrl(path) { return path || ''; },
    async removePhoto() {},
    async uploadBookPage(file) {
      return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(file); });
    },
    async bookUrl(path) { return path || ''; },
    async otherMember() { const o = meEmail() === 'a@preview' ? 'b@preview' : 'a@preview'; return { email: o, name: api.nameOf(o) }; },
    // Mimics the database rules so the preview behaves like the real thing.
    async treasures() {
      const me = meEmail();
      return read('treasures').map(withState)
        .filter(t => t.author === me || (t.recipient === me && (t.kind === 'dated' || t.unlocked)))
        .map(t => (t.author === me || t.unlocked ? t : { ...t, content: null }))
        .sort((a, b) => (a.unlock_on < b.unlock_on ? -1 : 1));
    },
    async plantTreasure({ recipient, kind, unlock_on, title, hint, body, link, file }) {
      const photo = file ? await api.uploadPhoto(file) : null;
      write('treasures', [...read('treasures'), { id: crypto.randomUUID(), author: meEmail(), recipient, kind, unlock_on, title, hint,
        opened_at: null, created_at: new Date().toISOString(), content: { body, link, photo } }]);
    },
    async openTreasure(id) {
      write('treasures', read('treasures').map(t => (t.id === id && !t.opened_at ? { ...t, opened_at: new Date().toISOString() } : t)));
    },
    async hiddenCount() {
      const me = meEmail();
      return read('treasures').filter(t => t.recipient === me && t.kind === 'hidden' && t.unlock_on > todayIST()).length;
    },
    async removeTreasure(t) { write('treasures', read('treasures').filter(x => x.id !== t.id)); },
    async treasurePhotoUrl(path) { return path || ''; },
    subscribe(table, cb) {
      (listeners[table] ||= []).push(cb);
      const onStorage = e => { if (e.key === KEY + table) cb(); };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners[table] = listeners[table].filter(x => x !== cb);
        window.removeEventListener('storage', onStorage);
      };
    },
  };
  return api;
}

export const db = isPreview ? previewBackend() : await supabaseBackend();

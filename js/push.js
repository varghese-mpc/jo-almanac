// Web Push: opt-in only, always from a tap. The server side lives in the `notify` edge function.
import { VAPID_PUBLIC_KEY } from './config.js';

const DISMISS = 'almanac-push-dismissed';
const standalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const b64 = s => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

async function currentSub() {
  try { const reg = await navigator.serviceWorker.ready; return await reg.pushManager.getSubscription(); } catch { return null; }
}

// 'ios-hint' | 'unsupported' | 'denied' | 'default' | 'off' | 'on'
export async function pushState() {
  if (!pushSupported()) return isIOS() && !standalone() ? 'ios-hint' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'default') return 'default';
  return (await currentSub()) ? 'on' : 'off';
}

// Must be called from a user tap (it asks for permission).
export async function enablePush(db) {
  if (!pushSupported()) throw new Error('Notifications are not supported here');
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications were not allowed');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ||
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC_KEY) });
  await db.savePushSub(sub);
  return sub;
}

export async function disablePush(db) {
  const sub = await currentSub();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => {});
  await db.deletePushSub(endpoint).catch(() => {});
}

const HINT = 'On iPhone: Share → Add to Home Screen, then open from there to turn on notifications.';

// Quiet re-sync: if already on, make sure the server has this device's subscription.
async function resync(db) { const s = await currentSub(); if (s && Notification.permission === 'granted') db.savePushSub(s).catch(() => {}); }

// Dismissible card at the top of the Today page.
export async function mountPushPill(host, db) {
  try {
    const st = await pushState();
    if (st === 'on') { resync(db); return; }
    if (localStorage.getItem(DISMISS) || !(st === 'default' || st === 'ios-hint')) return;
    const box = document.createElement('div');
    box.className = 'push-pill';
    box.innerHTML = st === 'ios-hint'
      ? `<span class="pp-ic">🔔</span><span class="pp-tx">${HINT}</span><button class="pp-x" aria-label="Dismiss">×</button>`
      : `<button class="pp-go"><span class="pp-ic">🔔</span><span class="pp-tx"><b>Turn on notifications</b><small>Know when a moment, note or treasure arrives</small></span></button><button class="pp-x" aria-label="Dismiss">×</button>`;
    box.querySelector('.pp-x').onclick = () => { try { localStorage.setItem(DISMISS, '1'); } catch {} box.remove(); };
    const go = box.querySelector('.pp-go');
    if (go) go.onclick = async () => {
      try { await enablePush(db); box.remove(); } catch (e) { go.querySelector('small').textContent = e.message; }
    };
    host.prepend(box);
  } catch {}
}

// Toggle row at the bottom of the Treasure page.
export async function mountPushRow(host, db) {
  if (!host) return;
  try {
    const paint = async () => {
      const st = await pushState();
      if (st === 'unsupported') { host.innerHTML = ''; return; }
      if (st === 'ios-hint') { host.innerHTML = `<p class="push-hint">${HINT}</p>`; return; }
      if (st === 'denied') { host.innerHTML = `<div class="push-row"><span>🔔 Notifications</span><b>Blocked in browser settings</b></div>`; return; }
      const on = st === 'on';
      host.innerHTML = `<div class="push-row"><span>🔔 Notifications</span><button class="btn small ${on ? 'ghost' : ''}" id="push-toggle">${on ? 'On' : 'Off'}</button></div>`;
      host.querySelector('#push-toggle').onclick = async e => {
        e.target.disabled = true;
        try { on ? await disablePush(db) : await enablePush(db); } catch {}
        paint();
      };
    };
    await paint();
  } catch {}
}

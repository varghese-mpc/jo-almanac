// Locket-style in-app camera: opens straight to the camera, flip front/back,
// shutter, then add a caption on the photo. Falls back to the file picker.
import { esc } from './ui.js';

export function openCamera({ allowText = true } = {}) {
  return new Promise(resolve => {
    const root = document.createElement('div');
    root.className = 'cam';
    root.innerHTML = `
      <div class="cam-frame">
        <video playsinline autoplay muted></video>
        <img class="cam-shot" alt="" hidden>
        <div class="cam-text" hidden contenteditable="true" data-ph="Type something…"></div>
        <input class="cam-caption" maxlength="60" placeholder="Add a caption" hidden>
        <p class="cam-msg" hidden></p>
      </div>
      <div class="cam-bar">
        <button class="cam-btn" data-close aria-label="Close">✕</button>
        <button class="cam-shutter" aria-label="Take photo"></button>
        <button class="cam-btn" data-flip aria-label="Flip camera">⟲</button>
      </div>
      <div class="cam-bar cam-after" hidden>
        <button class="cam-btn" data-retake aria-label="Retake">↺</button>
        <button class="cam-send">Send ♥</button>
        <span style="width:48px"></span>
      </div>
      <div class="cam-modes">
        <label class="cam-pick">🖼 Gallery<input type="file" accept="image/*" hidden></label>
        ${allowText ? '<button class="cam-pick" data-text>Aa Text</button>' : ''}
      </div>`;
    document.body.append(root);
    const $ = s => root.querySelector(s);
    const video = $('video'), shot = $('.cam-shot'), cap = $('.cam-caption'), txt = $('.cam-text'), msg = $('.cam-msg');
    let stream = null, facing = 'environment', blob = null, textMode = false;

    const stop = () => stream?.getTracks().forEach(t => t.stop());
    const done = val => { stop(); root.remove(); resolve(val); };
    const after = on => {
      root.querySelector('.cam-bar:not(.cam-after)').hidden = on;
      $('.cam-after').hidden = !on;
      $('.cam-modes').hidden = on;
    };

    async function start() {
      stop();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1440 }, height: { ideal: 1440 } }, audio: false });
        // iOS Safari only shows a live preview if the video is muted, inline and explicitly played.
        video.muted = true;
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        video.setAttribute('autoplay', '');
        video.srcObject = stream;
        video.classList.toggle('mirror', facing === 'user');
        await new Promise(res => { if (video.readyState >= 1) res(); else video.onloadedmetadata = res; });
        await video.play().catch(() => {});
        msg.hidden = true;
      } catch {
        msg.hidden = false;
        msg.textContent = 'Camera not available here. Pick from the gallery or write something.';
      }
    }

    $('[data-close]').onclick = () => done(null);
    $('[data-flip]').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; start(); };
    $('.cam-shutter').onclick = () => {
      if (!video.videoWidth) return;
      const s = Math.min(video.videoWidth, video.videoHeight);
      const c = document.createElement('canvas');
      c.width = c.height = s;
      const g = c.getContext('2d');
      if (facing === 'user') { g.translate(s, 0); g.scale(-1, 1); }
      g.drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, 0, 0, s, s);
      c.toBlob(b => { blob = b; shot.src = URL.createObjectURL(b); shot.hidden = false; video.hidden = true; cap.hidden = false; after(true); cap.focus(); }, 'image/jpeg', 0.9);
    };
    $('.cam-pick input').onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      blob = f; shot.src = URL.createObjectURL(f); shot.hidden = false; video.hidden = true; cap.hidden = false; after(true);
    };
    root.querySelector('[data-text]')?.addEventListener('click', () => {
      textMode = true; blob = null; video.hidden = true; shot.hidden = true; msg.hidden = true; txt.hidden = false; after(true); txt.focus();
    });
    $('[data-retake]').onclick = () => {
      blob = null; textMode = false; shot.hidden = true; txt.hidden = true; cap.hidden = true; cap.value = ''; txt.textContent = ''; video.hidden = false; after(false);
    };
    $('.cam-send').onclick = () => {
      const note = textMode ? txt.innerText.trim() : cap.value.trim();
      if (!blob && !note) return;
      done({ blob, note });
    };
    start();
  });
}

export const REACTIONS = ['♥', '😂', '🥹', '🔥', '😘', '🫂'];
export const reactionBar = (m, me) => `
  <div class="react-bar" data-nodrag>
    ${REACTIONS.map(r => `<button data-react="${esc(m.id)}" data-emoji="${esc(r)}" class="${m.reactions?.[me] === r ? 'on' : ''}">${esc(r)}</button>`).join('')}
  </div>`;

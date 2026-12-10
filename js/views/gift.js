// The birthday gift screen: shown to Jo instead of the app until she has unwrapped the book.
import { confetti } from '../deck.js';

export async function render(el, { onUnwrap }) {
  el.innerHTML = `
    <div class="gift">
      <button class="gift-card" aria-label="Tap to unwrap your gift">
        <span class="gift-ico">🎁</span>
        <h2>For Jo, on her birthday</h2>
        <p>Tap to unwrap</p>
      </button>
    </div>`;
  const card = el.querySelector('.gift-card');
  let t = 0;
  card.onclick = () => {
    if (card.classList.contains('open')) return;
    card.classList.add('open');
    confetti();
    setTimeout(confetti, 500);
    setTimeout(confetti, 1000);
    t = setTimeout(onUnwrap, 1100);
  };
  return () => clearTimeout(t);
}

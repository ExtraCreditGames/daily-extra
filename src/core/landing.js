// The Daily Extra landing page: roughly when the next set arrives, a quiet "Completed" on finished puzzles, and clearing local notes.
import { chooseDate } from './date.js';
import { nextBox } from './next.js';
import { createStore, pickStorage } from './store.js';
import { $ } from './dom.js';

const { key } = chooseDate({ now: new Date(), search: location.search, hostname: location.hostname });
document.querySelector('.cards').after(nextBox(key, 'set', { compact: true }));
// Back to top: shows once the cards have scrolled away, so the About and Privacy notes are one tap from the top.
const up = $('to-top'), cards = document.querySelector('.cards');
const showUp = () => { up.hidden = cards.getBoundingClientRect().bottom > 0; };
addEventListener('scroll', showUp, { passive: true }); showUp();
const { storage } = pickStorage(window);
const store = createStore(storage, { today: key });
function paint() {
  for (const card of document.querySelectorAll('.pcard')) {
    const st = store.status(`${card.dataset.type}-${key}`);
    card.querySelector('.state').textContent = st === 'completed' ? 'Completed' : st === 'in-progress' ? 'Started' : '';
  }
}
paint();
$('clear').addEventListener('click', () => {
  store.clearAll(); paint();
  $('clear-status').textContent = 'Cleared. Nothing from these puzzles is stored on this device now.';
});

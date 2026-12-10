// "Next puzzle" block: roughly when the next one arrives (the device's own midnight). Shown on the
// closing screen and the The Daily Extra page, never during play. It refreshes quietly while the page
// stays open (no live region, no ticking clock).
import { localDateKey, untilNext } from './date.js';
import { h } from './dom.js';

const WORDS = {
  puzzle: { label: 'Next puzzle', how: 'New puzzles arrive at midnight, your time.', out: 'A new puzzle arrived at midnight. This one stays here until you leave.' },
  set: { label: 'Next puzzles', how: 'New puzzles arrive at midnight, your time.', out: 'New puzzles arrived at midnight. Reload this page to see them.' },
};

/** Build the block for the puzzle(s) of `key`. `kind` is 'puzzle' or 'set'. */
export function nextBox(key, kind = 'puzzle', { now = () => new Date(), win = globalThis } = {}) {
  const W = WORDS[kind];
  const when = h('p', { class: 'next-when' });
  const how = h('p', { class: 'next-how' });
  const paint = () => {
    const t = now();
    const out = localDateKey(t) > key;
    when.textContent = out ? 'Out now' : untilNext(t);
    how.textContent = out ? W.out : W.how;
  };
  paint();
  win.setInterval?.(paint, 60_000);
  win.document?.addEventListener('visibilitychange', paint);
  return h('div', { class: 'next' },
    h('span', { class: 'moon', 'aria-hidden': 'true' }),
    h('div', { class: 'next-text' }, h('span', { class: 'label', text: W.label }), when, how));
}
